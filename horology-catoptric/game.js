import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './src/config.js';
import { createAchievementManager } from './src/achievements.js';
import { createAudioManager } from './src/audio.js';
import { createCelebrationController } from './src/celebration.js';
import {
  formatCountdown,
  getLevelTimeLimitSeconds,
  getTimerWarningLevel,
} from './src/timer.js';
import { createLevelTransitionController } from './src/transition.js';
import {
  getGravityState,
  registerSuccessfulAction,
  resetGravityBody,
  resetGravityState,
  stepAdvancedGravityMovement,
  stepGravityMovement,
} from './src/gravity.js';
import {
  checkMainspringCollisions,
  updateMainspringHazards,
} from './src/hazards/mainspring.js';
import { createInputManager } from './src/input.js';
import { createLevelManager } from './src/levels/index.js';
import {
  createSecretLevelRegistry,
  isValidSecretChamberId,
} from './src/levels/secret-levels.js';
import {
  findEscapementAtPoint,
  resetEscapements,
  toggleEscapement,
} from './src/mechanisms/escapement.js';
import {
  evaluateMasterMechanism,
  resetMasterMechanism,
} from './src/mechanisms/master-mechanism.js';
import { TOTAL_LEVELS, createProgressionManager } from './src/progression.js';
import {
  TOTAL_SECRET_CHAMBERS,
  createSecretProgressionManager,
} from './src/secret-progression.js';
import { findReflectorAtPoint, rotateReflector } from './src/reflectors.js';
import {
  canvasToWorldCoords,
  computeOpticalTrace,
  createScene,
  renderEnvironment,
} from './src/renderer.js';
import {
  ADVENTURES,
  createInitialState,
  isValidAdventure,
  normalizeAdventure,
} from './src/state.js';

export { createInitialState };

export const SECRET_UNLOCK_NOTIFICATION_TITLE = 'SECRET CHAMBERS UNLOCKED';

export const RESET_SCOPES = Object.freeze({
  MAIN: 'main',
  SECRET: 'secret',
  BOTH: 'both',
});

/**
 * Resolves and validates URL/launch adventure & level parameters so locked
 * Secret Chambers or invalid adventure identifiers can never bypass locks.
 *
 * @param {string | URLSearchParams} search
 * @param {{
 *   progression?: { isLevelUnlocked?: (id: number) => boolean, isGameCompleted?: () => boolean },
 *   secretProgression?: { isUnlocked?: () => boolean, isChamberUnlocked?: (id: number) => boolean },
 * }} [managers]
 */
export function resolveLaunchRequest(search = '', managers = {}) {
  const params =
    search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  const rawAdventure = params.get('adventure') ?? params.get('mode');
  const hasSecretParam =
    params.has('chamber') ||
    params.has('secret') ||
    (typeof rawAdventure === 'string' && rawAdventure.toLowerCase() === ADVENTURES.SECRET);

  if (rawAdventure !== null && rawAdventure !== '') {
    const normalizedLower = rawAdventure.toLowerCase();
    if (!isValidAdventure(normalizedLower)) {
      return {
        adventure: ADVENTURES.MAIN,
        levelId: 1,
        hasExplicitLevelParam: false,
        accessDenied: true,
        reason: 'invalid-adventure',
        openMenuFallback: true,
      };
    }
  }

  if (hasSecretParam) {
    const isSecretUnlocked = Boolean(
      managers.secretProgression?.isUnlocked?.() || managers.progression?.isGameCompleted?.()
    );
    if (!isSecretUnlocked) {
      return {
        adventure: ADVENTURES.MAIN,
        levelId: 1,
        hasExplicitLevelParam: false,
        accessDenied: true,
        reason: 'secret-locked',
        openMenuFallback: true,
      };
    }

    const rawChamber = params.get('chamber') ?? params.get('level');
    const parsedChamber = Number(rawChamber);
    const requestedChamber =
      isValidSecretChamberId(parsedChamber) &&
      (managers.secretProgression?.isChamberUnlocked?.(parsedChamber) ?? parsedChamber === 1)
        ? parsedChamber
        : 1;

    return {
      adventure: ADVENTURES.SECRET,
      levelId: requestedChamber,
      hasExplicitLevelParam: true,
      accessDenied: false,
      reason: null,
      openMenuFallback: false,
    };
  }

  const parsedLevel = Number(params.get('level'));
  const requestedLevel = Number.isInteger(parsedLevel) && parsedLevel >= 1 ? parsedLevel : 1;
  return {
    adventure: ADVENTURES.MAIN,
    levelId: requestedLevel,
    hasExplicitLevelParam: params.has('level'),
    accessDenied: false,
    reason: null,
    openMenuFallback: false,
  };
}

/**
 * Initializes the HTML5 Canvas, loads the requested level (default 1),
 * attaches input, gravity, and hazard systems, and prepares the animation loop.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {{ target?: EventTarget, enableInput?: boolean, levelId?: number, now?: () => number, validateAction?: Function }} [options]
 */
export function initGame(canvas, options = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('A valid HTML5 canvas element is required to initialize the game.');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context from canvas.');
  }

  if (!canvas.width || canvas.width <= 0) {
    canvas.width = DEFAULT_CANVAS_WIDTH;
  }
  if (!canvas.height || canvas.height <= 0) {
    canvas.height = DEFAULT_CANVAS_HEIGHT;
  }

  const state = createInitialState();
  const levelManager = options.levelManager ?? createLevelManager();
  const secretLevelRegistry = options.secretLevelRegistry ?? createSecretLevelRegistry();
  const progression =
    options.progression ?? createProgressionManager({ storage: options.storage });
  const secretProgression =
    options.secretProgression ?? createSecretProgressionManager({ storage: options.storage });

  // Sync legacy/pre-completed Main Adventure saves silently without emitting a toast.
  if (progression.isGameCompleted?.() && !secretProgression.isUnlocked()) {
    secretProgression.unlockBonusAdventure();
  }

  const requestedAdventureRaw = options.adventure;
  const requestedLevelId = options.levelId ?? 1;
  let unlockNotice = '';
  let accessDeniedReason = null;
  let activeSecretLevel = null;
  let initialAdventure = ADVENTURES.MAIN;
  let initialLevelId = 1;

  if (requestedAdventureRaw !== undefined && !isValidAdventure(requestedAdventureRaw)) {
    accessDeniedReason = 'invalid-adventure';
    unlockNotice = 'Invalid adventure identifier. Returning to Main Adventure.';
  } else if (requestedAdventureRaw === ADVENTURES.SECRET) {
    if (!secretProgression.isUnlocked()) {
      accessDeniedReason = 'secret-locked';
      unlockNotice = 'Complete all 5 Main Adventure levels to unlock Secret Chambers.';
    } else {
      initialAdventure = ADVENTURES.SECRET;
      if (
        isValidSecretChamberId(requestedLevelId) &&
        secretProgression.isChamberUnlocked(requestedLevelId)
      ) {
        initialLevelId = requestedLevelId;
      } else if (requestedLevelId !== 1) {
        unlockNotice = isValidSecretChamberId(requestedLevelId)
          ? 'Complete the previous Secret Chamber to unlock this chamber.'
          : `Requested Secret Chamber ${requestedLevelId} does not exist.`;
      }
    }
  } else {
    const isSupportedRequest = levelManager.getSupportedLevelIds().includes(requestedLevelId);
    if (isSupportedRequest && progression.isLevelUnlocked(requestedLevelId)) {
      initialLevelId = requestedLevelId;
    } else if (requestedLevelId !== 1) {
      unlockNotice = isSupportedRequest
        ? 'Complete the previous level to unlock this level.'
        : `Requested level ${requestedLevelId} does not exist.`;
    }
  }

  if (initialAdventure === ADVENTURES.SECRET) {
    activeSecretLevel = secretLevelRegistry.getChamberConfig(initialLevelId);
    state.adventure = ADVENTURES.SECRET;
    state.currentLevel = initialLevelId;
  } else {
    levelManager.loadLevel(initialLevelId);
    state.adventure = ADVENTURES.MAIN;
    state.currentLevel = initialLevelId;
  }

  const scene = createScene(canvas.width, canvas.height);
  const enableInput = options.enableInput ?? true;
  const now = options.now ?? (() => Date.now());
  const input = enableInput
    ? createInputManager({
        target: options.target ?? globalThis.window,
        canvas,
        now,
      })
    : null;

  let rafId = null;
  let running = false;
  let startTimeMs = null;
  let lastFrameTimeMs = null;
  let lastTrace = null;
  let lastRotationAtMs = null;
  let lastCollisionResetAtMs = null;
  let completedAtMs = null;
  let hasCompleted = false;
  let isHandlingCollision = false;
  let isTransitioningLevel = false;
  let celebrationState = null;
  let transitionState = null;
  let selectedReflectorId = null;
  let lastHazardCollision = { collided: false, touching: false, hits: [], firstHit: null };
  let lastObservedReflectionCount = null;
  let secretUnlockNotificationCount = 0;
  let lastSecretUnlockNotification = null;
  let timeLimitSeconds = getLevelTimeLimitSeconds(initialLevelId, initialAdventure);
  let timeRemainingSeconds = timeLimitSeconds;
  let hasTimedOut = false;
  let lastDisplayedTimerSecond = Math.ceil(timeRemainingSeconds);
  let lastWarningLevel = getTimerWarningLevel(timeRemainingSeconds);
  const stateListeners = new Set();
  const completionListeners = new Set();
  const secretUnlockListeners = new Set();
  const collisionListeners = new Set();
  const audioListeners = new Set();
  const frameTickListeners = new Set();
  const timeoutListeners = new Set();

  function getActiveLevel() {
    return state.adventure === ADVENTURES.SECRET
      ? activeSecretLevel
      : levelManager.getActiveLevel();
  }

  function getTimerState() {
    const remaining = Math.max(0, timeRemainingSeconds);
    return {
      adventure: state.adventure,
      timeLimitSeconds,
      remainingSeconds: remaining,
      formatted: formatCountdown(remaining),
      warningLevel: getTimerWarningLevel(remaining),
      timedOut: hasTimedOut,
    };
  }

  function syncLevelTimerFor(levelId, preserveTimer = false, adventure = state.adventure) {
    const limit = getLevelTimeLimitSeconds(levelId, adventure);
    timeLimitSeconds = limit;
    if (!preserveTimer || !Number.isFinite(timeRemainingSeconds)) {
      timeRemainingSeconds = limit;
    }
    hasTimedOut = false;
    lastDisplayedTimerSecond = Math.ceil(timeRemainingSeconds);
    lastWarningLevel = getTimerWarningLevel(timeRemainingSeconds);
  }

  function notifyTimeout(payload) {
    for (const listener of [...timeoutListeners]) {
      listener(payload);
    }
  }

  function notifyAudioEvent(event) {
    for (const listener of [...audioListeners]) {
      listener(event);
    }
  }

  function getActiveReflectors() {
    if (state.reflectors?.length) {
      return state.reflectors;
    }
    return getActiveLevel()?.reflectors ?? [];
  }

  function getActiveReceivers() {
    if (state.receivers?.length) {
      return state.receivers;
    }
    return getActiveLevel()?.receivers ?? [];
  }

  function getActiveHazards() {
    if (state.hazards?.length) {
      return state.hazards;
    }
    return getActiveLevel()?.hazards ?? [];
  }

  function getActiveEscapements() {
    if (state.escapements?.length) {
      return state.escapements;
    }
    return getActiveLevel()?.escapements ?? [];
  }

  function getSelectedReflector() {
    if (!selectedReflectorId) {
      return null;
    }
    return (
      getActiveReflectors().find(
        (reflector) => reflector.id === selectedReflectorId && reflector.active
      ) ?? null
    );
  }

  function notifyStateChange() {
    const gravity = getGravityState(state);
    for (const listener of [...stateListeners]) {
      listener(state, gravity, getActiveLevel());
    }
  }

  function notifySecretUnlocked(notificationPayload) {
    for (const listener of [...secretUnlockListeners]) {
      listener(notificationPayload);
    }
  }

  function notifyLevelComplete(progressionResult = null, secretMeta = {}) {
    const activeLevel = getActiveLevel();
    const activeAdventure = normalizeAdventure(activeLevel?.adventure ?? state.adventure);
    const payload = {
      adventure: activeAdventure,
      level: activeLevel,
      state,
      gravity: getGravityState(state),
      trace: lastTrace,
      progression:
        activeAdventure === ADVENTURES.SECRET
          ? secretProgression.getSnapshot()
          : progression.getSnapshot(),
      mainProgression: progression.getSnapshot(),
      secretProgression: secretProgression.getSnapshot(),
      progressionResult,
      secretUnlocked: Boolean(secretMeta.secretUnlocked ?? secretProgression.isUnlocked()),
      secretNewlyUnlocked: Boolean(secretMeta.secretNewlyUnlocked),
      unlockNotice,
    };
    for (const listener of [...completionListeners]) {
      listener(payload);
    }
  }

  function isLevelSolved(trace) {
    const activeLevel = getActiveLevel();
    if (activeLevel?.masterMechanism && !activeLevel.masterMechanism.activated) {
      return false;
    }
    const activeReceivers = getActiveReceivers().filter((r) => r && r.active);
    if (activeReceivers.length === 0 || !trace) {
      return false;
    }
    const hitSet = new Set(trace.illuminatedReceiverIds ?? []);
    return activeReceivers.every(
      (receiver) => receiver.illuminated && hitSet.has(receiver.id)
    );
  }

  function notifyHazardCollision(collision) {
    const payload = {
      adventure: state.adventure,
      levelId: getActiveLevel()?.id ?? state.currentLevel,
      collision,
    };
    for (const listener of [...collisionListeners]) {
      listener(payload);
    }
  }

  function evaluateCollisions() {
    const activeLevel = getActiveLevel();
    const hazards = getActiveHazards();
    if (!activeLevel?.gravityBody || hazards.length === 0) {
      lastHazardCollision = { collided: false, touching: false, hits: [], firstHit: null };
      return lastHazardCollision;
    }
    lastHazardCollision = checkMainspringCollisions(activeLevel.gravityBody, hazards);
    return lastHazardCollision;
  }

  function handleHazardCollisionReset(collision) {
    if (isHandlingCollision || state.status !== 'playing') {
      return false;
    }
    isHandlingCollision = true;
    try {
      lastCollisionResetAtMs = now();
      resetLevel({ preserveCollisionFlash: true, preserveTimer: true });
      notifyHazardCollision(collision);
      return true;
    } finally {
      isHandlingCollision = false;
    }
  }

  function isInteractionAllowed() {
    if (celebrationState?.active || transitionState?.active) {
      return false;
    }
    return typeof options.canInteract !== 'function' || Boolean(options.canInteract());
  }

  function update(dtSeconds) {
    if (
      state.status !== 'playing' ||
      isHandlingCollision ||
      !isInteractionAllowed() ||
      !Number.isFinite(dtSeconds) ||
      dtSeconds <= 0
    ) {
      return;
    }

    const activeLevel = getActiveLevel();
    const hazards = getActiveHazards();
    if (hazards.length > 0) {
      updateMainspringHazards(hazards, dtSeconds);
    }

    if (activeLevel?.gravityBody) {
      const bounds = {
        cx: scene.cx,
        cy: scene.cy,
        radius: scene.innerRadius - 6,
      };
      if (activeLevel.gravityConfig?.enabled) {
        stepAdvancedGravityMovement(activeLevel.gravityBody, state, dtSeconds, {
          ...activeLevel.gravityConfig,
          bounds: activeLevel.gravityConfig.bounds ?? bounds,
          obstacles: activeLevel.gravityConfig.solidObstacles
            ? activeLevel.obstacles ?? []
            : [],
        });
      } else {
        stepGravityMovement(activeLevel.gravityBody, state, dtSeconds, {
          acceleration: 260,
          maxSpeed: 280,
          bounds,
        });
      }
    }

    const collision = evaluateCollisions();
    if (collision.collided) {
      handleHazardCollisionReset(collision);
    }

    if (state.status === 'playing' && !hasTimedOut) {
      timeRemainingSeconds = Math.max(0, timeRemainingSeconds - dtSeconds);
      if (timeRemainingSeconds <= 0) {
        timeRemainingSeconds = 0;
        hasTimedOut = true;
        state.status = 'timeout';
        selectedReflectorId = null;
        render(0);
        notifyAudioEvent({
          type: 'timeout',
          levelId: activeLevel?.id ?? state.currentLevel,
        });
        notifyTimeout({
          level: activeLevel,
          timer: getTimerState(),
        });
        notifyStateChange();
        return;
      }

      const currentSecond = Math.ceil(timeRemainingSeconds);
      const currentWarning = getTimerWarningLevel(timeRemainingSeconds);
      if (currentSecond !== lastDisplayedTimerSecond || currentWarning !== lastWarningLevel) {
        lastDisplayedTimerSecond = currentSecond;
        lastWarningLevel = currentWarning;
        notifyStateChange();
      }
    }
  }

  function renderFrame(timeSeconds, nowMs, precomputedOptical = null) {
    const baseFeedback = input ? input.getFeedbackState() : null;
    const feedback = {
      ...(baseFeedback ?? {}),
      selectedReflectorId,
      nowMs,
    };
    const gravityFeedback = {
      ...getGravityState(state),
      lastRotationAtMs,
      nowMs,
    };
    const completionFeedback = {
      completed: state.status === 'completed',
      completedAtMs,
      lastCollisionResetAtMs,
      nowMs,
      hazardCollision: lastHazardCollision,
      celebration: celebrationState,
      transition: transitionState,
    };
    return renderEnvironment(
      ctx,
      canvas.width,
      canvas.height,
      state,
      timeSeconds,
      scene,
      feedback,
      gravityFeedback,
      getActiveLevel(),
      completionFeedback,
      precomputedOptical
    );
  }

  function render(timeSeconds = 0) {
    const nowMs = now();
    const activeLevel = getActiveLevel();
    const optical = computeOpticalTrace(state, scene, activeLevel);
    lastTrace = optical.trace;

    if (activeLevel?.masterMechanism && state.status === 'playing') {
      evaluateMasterMechanism(activeLevel.masterMechanism, {
        receivers: getActiveReceivers(),
        escapements: getActiveEscapements(),
        gravityState: getGravityState(state),
        state,
        gravityBody: activeLevel.gravityBody ?? null,
        trace: lastTrace,
      });
    }

    let completionResult = null;
    let secretUnlockResult = null;
    if (state.status === 'playing' && !hasCompleted && isLevelSolved(lastTrace)) {
      hasCompleted = true;
      state.status = 'completed';
      completedAtMs = nowMs;
      selectedReflectorId = null;

      const activeId = activeLevel?.id ?? state.currentLevel;
      const activeAdventure = normalizeAdventure(activeLevel?.adventure ?? state.adventure);

      if (activeAdventure === ADVENTURES.SECRET) {
        completionResult = secretProgression.completeChamber(activeId);
        if (completionResult.newlyUnlockedChamber) {
          unlockNotice = `Secret Chamber ${completionResult.newlyUnlockedChamber} Unlocked!`;
        } else if (completionResult.bonusCompleted) {
          unlockNotice = 'All 5 Secret Chambers Completed!';
        }
      } else {
        completionResult = progression.completeLevel(activeId);
        if (completionResult.newlyUnlockedLevel) {
          const isSupported = levelManager
            .getSupportedLevelIds()
            .includes(completionResult.newlyUnlockedLevel);
          unlockNotice = isSupported
            ? `Level ${completionResult.newlyUnlockedLevel} Unlocked!`
            : `Level ${completionResult.newlyUnlockedLevel} Unlocked (Coming in a future phase)!`;
        } else if (completionResult.gameCompleted) {
          unlockNotice = 'All 5 Chambers Completed!';
          secretUnlockResult = secretProgression.unlockBonusAdventure();
          if (secretUnlockResult?.newlyUnlocked) {
            unlockNotice = SECRET_UNLOCK_NOTIFICATION_TITLE;
            secretUnlockNotificationCount += 1;
            lastSecretUnlockNotification = {
              id: 'secret_chambers_unlocked',
              title: SECRET_UNLOCK_NOTIFICATION_TITLE,
              description: 'All 5 Main Chambers completed. Secret Chambers is now unlocked.',
              unlockedAtLevel: activeId,
              count: secretUnlockNotificationCount,
            };
          }
        }
      }
    }

    lastTrace = renderFrame(timeSeconds, nowMs, optical);

    const currentReflections = lastTrace?.reflectionCount ?? 0;
    if (lastObservedReflectionCount === null) {
      lastObservedReflectionCount = currentReflections;
    } else if (state.status === 'playing' && currentReflections > lastObservedReflectionCount) {
      notifyAudioEvent({ type: 'reflect', reflectionCount: currentReflections });
    }
    lastObservedReflectionCount = currentReflections;

    if (completionResult) {
      notifyLevelComplete(completionResult, {
        secretUnlocked: secretProgression.isUnlocked(),
        secretNewlyUnlocked: Boolean(secretUnlockResult?.newlyUnlocked),
      });
      if (secretUnlockResult?.newlyUnlocked && lastSecretUnlockNotification) {
        notifySecretUnlocked(lastSecretUnlockNotification);
      }
      notifyStateChange();
    }

    return lastTrace;
  }

  function selectReflectorAt(x, y) {
    if (state.status !== 'playing') {
      return null;
    }
    const hit = findReflectorAtPoint(getActiveReflectors(), x, y);
    selectedReflectorId = hit ? hit.id : null;
    render(0);
    notifyStateChange();
    return hit;
  }

  function cycleSelectedReflector() {
    if (state.status !== 'playing') {
      return null;
    }
    const active = getActiveReflectors().filter((r) => r && r.active);
    if (active.length === 0) {
      selectedReflectorId = null;
      return null;
    }
    const idx = active.findIndex((r) => r.id === selectedReflectorId);
    const next = active[(idx + 1) % active.length];
    selectedReflectorId = next.id;
    render(0);
    notifyStateChange();
    return next;
  }

  function toggleEscapementAt(x, y) {
    if (state.status !== 'playing') {
      return { accepted: false, toggled: false };
    }
    const hit = findEscapementAtPoint(getActiveEscapements(), x, y);
    if (!hit) {
      return { accepted: false, toggled: false };
    }
    const result = toggleEscapement(hit);
    if (!result.toggled) {
      return { accepted: false, toggled: false };
    }
    const actionResult = performAction({
      type: 'escapement:toggle',
      valid: true,
      escapementId: hit.id,
      state: result.state,
    });
    if (actionResult.accepted) {
      notifyAudioEvent({ type: 'escapement', escapementId: hit.id, state: result.state });
    }
    return {
      ...actionResult,
      toggled: true,
      escapementId: hit.id,
      state: result.state,
    };
  }

  function isActionValid(action) {
    if (action === false || action?.valid === false) {
      return false;
    }
    if (
      typeof options.validateAction === 'function' &&
      !options.validateAction(action, state, scene)
    ) {
      return false;
    }
    return true;
  }

  function performAction(action = { type: 'interact', valid: true }) {
    const valid = isActionValid(action);
    const result = registerSuccessfulAction(state, {
      valid,
      type: action?.type ?? 'action',
    });
    if (result.rotated) {
      lastRotationAtMs = now();
      notifyAudioEvent({ type: 'gravity', direction: result.currentDirection });
    }
    if (result.accepted) {
      render(0);
      if (state.status !== 'completed') {
        notifyStateChange();
      }
    }
    return result;
  }

  function rotateSelectedReflector(direction, customStep) {
    if (state.status !== 'playing') {
      return { accepted: false, rotated: false };
    }

    const reflector = getSelectedReflector();
    if (!reflector || !Number.isFinite(direction) || direction === 0) {
      return { accepted: false, rotated: false };
    }

    const step = customStep ?? reflector.rotationStep ?? Math.PI / 36;
    const rotResult = rotateReflector(reflector, direction * step);
    if (!rotResult.rotated) {
      return { accepted: false, rotated: false };
    }

    const actionResult = performAction({
      type: 'reflector:rotate',
      valid: true,
      reflectorId: reflector.id,
      direction,
    });
    if (actionResult.accepted) {
      notifyAudioEvent({ type: 'rotate', reflectorId: reflector.id, direction });
    }

    return {
      ...actionResult,
      reflectorId: reflector.id,
      angle: rotResult.angle,
    };
  }

  function applyLevelReset(levelConfig, resetOptions = {}) {
    const targetAdventure = normalizeAdventure(levelConfig.adventure ?? state.adventure);
    state.adventure = targetAdventure;
    state.currentLevel = levelConfig.id;
    resetGravityState(state);
    resetGravityBody(levelConfig.gravityBody);
    resetEscapements(levelConfig.escapements ?? getActiveEscapements());
    resetMasterMechanism(levelConfig.masterMechanism);
    state.status = 'playing';
    hasCompleted = false;
    completedAtMs = null;
    lastRotationAtMs = null;
    if (!resetOptions.preserveCollisionFlash) {
      lastCollisionResetAtMs = null;
    }
    selectedReflectorId = null;
    lastHazardCollision = { collided: false, touching: false, hits: [], firstHit: null };
    lastObservedReflectionCount = null;
    syncLevelTimerFor(levelConfig.id, Boolean(resetOptions.preserveTimer), targetAdventure);
    render(0);
    notifyStateChange();
    return levelConfig;
  }

  function loadLevel(levelId = 1, adventure = ADVENTURES.MAIN) {
    if (!isValidAdventure(adventure)) {
      accessDeniedReason = 'invalid-adventure';
      unlockNotice = 'Invalid adventure identifier.';
      notifyStateChange();
      return null;
    }

    if (adventure === ADVENTURES.SECRET) {
      if (!secretProgression.isUnlocked()) {
        accessDeniedReason = 'secret-locked';
        unlockNotice = 'Complete all 5 Main Adventure levels to unlock Secret Chambers.';
        notifyStateChange();
        return null;
      }
      if (!isValidSecretChamberId(levelId)) {
        unlockNotice = `Secret Chamber ${levelId} does not exist.`;
        notifyStateChange();
        return null;
      }
      if (!secretProgression.isChamberUnlocked(levelId)) {
        unlockNotice = 'Complete the previous Secret Chamber to unlock this chamber.';
        notifyStateChange();
        return null;
      }
      accessDeniedReason = null;
      unlockNotice = '';
      activeSecretLevel = secretLevelRegistry.getChamberConfig(levelId);
      return applyLevelReset(activeSecretLevel);
    }

    if (!progression.isLevelUnlocked(levelId)) {
      unlockNotice = 'Complete the previous level to unlock this level.';
      notifyStateChange();
      return null;
    }
    if (!levelManager.getSupportedLevelIds().includes(levelId)) {
      unlockNotice = `Level ${levelId} is unlocked and coming in a future phase.`;
      notifyStateChange();
      return null;
    }
    accessDeniedReason = null;
    activeSecretLevel = null;
    state.adventure = ADVENTURES.MAIN;
    unlockNotice = '';
    return applyLevelReset(levelManager.loadLevel(levelId));
  }

  function enterSecretChambers(chamberId = secretProgression.getHighestUnlockedChamber()) {
    return loadLevel(chamberId, ADVENTURES.SECRET);
  }

  function resetLevel(resetOptions = {}) {
    if (!resetOptions.preserveCollisionFlash) {
      unlockNotice = '';
    }
    if (state.adventure === ADVENTURES.SECRET) {
      const targetId = activeSecretLevel?.id ?? state.currentLevel ?? 1;
      activeSecretLevel = secretLevelRegistry.getChamberConfig(targetId);
      return applyLevelReset(activeSecretLevel, resetOptions);
    }
    return applyLevelReset(levelManager.resetActiveLevel(), resetOptions);
  }

  function getAvailableResetChoices() {
    const unlocked = secretProgression.isUnlocked();
    if (!unlocked) {
      return [
        {
          scope: RESET_SCOPES.MAIN,
          label: 'RESET MAIN ADVENTURE',
          description: 'Resets Main Adventure to Level 1. Secret Chambers remains locked.',
        },
        {
          scope: RESET_SCOPES.BOTH,
          label: 'RESET BOTH',
          description:
            'Resets Main Adventure to Level 1 and resets Secret Chambers progression. Secret Chambers remains locked.',
        },
      ];
    }

    return [
      {
        scope: RESET_SCOPES.MAIN,
        label: 'RESET MAIN ADVENTURE',
        description:
          'Resets Main Adventure to Level 1. Preserves Secret Chambers unlock status and progress.',
      },
      {
        scope: RESET_SCOPES.SECRET,
        label: 'RESET SECRET CHAMBERS',
        description:
          'Resets Secret Chambers to Chamber 1. Preserves its unlocked status and Main Adventure progress.',
      },
      {
        scope: RESET_SCOPES.BOTH,
        label: 'RESET BOTH',
        description:
          'Resets both adventures and locks Secret Chambers again until all five Main Adventure levels are completed.',
      },
    ];
  }

  function resetGame(resetOptions = {}) {
    if (!resetOptions.confirmed) {
      return { reset: false, cancelled: true };
    }

    const hasExplicitScope = resetOptions.scope !== undefined;
    const scope = hasExplicitScope ? resetOptions.scope : RESET_SCOPES.MAIN;
    if (
      scope !== RESET_SCOPES.MAIN &&
      scope !== RESET_SCOPES.SECRET &&
      scope !== RESET_SCOPES.BOTH
    ) {
      return { reset: false, cancelled: true };
    }

    if (scope === RESET_SCOPES.SECRET) {
      if (!secretProgression.isUnlocked()) {
        return { reset: false, cancelled: true };
      }
      secretProgression.resetChamberProgress();
      unlockNotice = '';
      if (state.adventure === ADVENTURES.SECRET) {
        activeSecretLevel = secretLevelRegistry.getChamberConfig(1);
        applyLevelReset(activeSecretLevel);
      } else {
        render(0);
        notifyStateChange();
      }
      return hasExplicitScope ? { reset: true, cancelled: false, scope } : { reset: true, cancelled: false };
    }

    if (scope === RESET_SCOPES.BOTH) {
      progression.resetProgress();
      secretProgression.resetAll();
      activeSecretLevel = null;
      lastSecretUnlockNotification = null;
      secretUnlockNotificationCount = 0;
      accessDeniedReason = null;
      state.adventure = ADVENTURES.MAIN;
      unlockNotice = '';
      applyLevelReset(levelManager.loadLevel(1));
      return hasExplicitScope ? { reset: true, cancelled: false, scope } : { reset: true, cancelled: false };
    }

    // RESET_SCOPES.MAIN: reset Main Adventure only; preserve Secret Chambers unlock & progress.
    progression.resetProgress();
    activeSecretLevel = null;
    accessDeniedReason = null;
    state.adventure = ADVENTURES.MAIN;
    unlockNotice = '';
    applyLevelReset(levelManager.loadLevel(1));
    return hasExplicitScope ? { reset: true, cancelled: false, scope } : { reset: true, cancelled: false };
  }

  function requestResetGame(confirmFn = options.confirmReset) {
    const decision = typeof confirmFn === 'function' ? confirmFn() : false;
    if (decision === true) {
      return resetGame({ confirmed: true });
    }
    if (decision && typeof decision === 'object' && decision.confirmed === true) {
      return resetGame({ confirmed: true, scope: decision.scope });
    }
    return { reset: false, cancelled: true };
  }

  function getNextLevelUiState() {
    if (state.status !== 'completed') {
      return {
        visible: false,
        showNextButton: false,
        showGameCompleted: false,
        nextLevel: null,
        buttonText: 'NEXT LEVEL',
        nextLabel: '',
        gameCompletedText: '',
      };
    }

    const activeLevel = getActiveLevel();
    const activeAdventure = normalizeAdventure(activeLevel?.adventure ?? state.adventure);
    const totalCount =
      activeAdventure === ADVENTURES.SECRET ? TOTAL_SECRET_CHAMBERS : TOTAL_LEVELS;
    const currentId = activeLevel?.id ?? state.currentLevel;

    if (currentId >= totalCount) {
      return {
        visible: true,
        showNextButton: false,
        showGameCompleted: true,
        nextLevel: null,
        buttonText: 'NEXT LEVEL',
        nextLabel: '',
        gameCompletedText:
          activeAdventure === ADVENTURES.SECRET ? 'SECRET CHAMBERS COMPLETED' : 'GAME COMPLETED',
      };
    }

    const nextId = currentId + 1;
    return {
      visible: true,
      showNextButton: true,
      showGameCompleted: false,
      nextLevel: nextId,
      buttonText: 'NEXT LEVEL',
      nextLabel:
        activeAdventure === ADVENTURES.SECRET
          ? `Next: Chamber ${nextId}`
          : `Next: Level ${nextId}`,
      gameCompletedText: '',
    };
  }

  function goToNextLevel() {
    if (isTransitioningLevel || state.status !== 'completed') {
      return null;
    }

    const activeLevel = getActiveLevel();
    const activeAdventure = normalizeAdventure(activeLevel?.adventure ?? state.adventure);
    const totalCount =
      activeAdventure === ADVENTURES.SECRET ? TOTAL_SECRET_CHAMBERS : TOTAL_LEVELS;
    const currentId = activeLevel?.id ?? state.currentLevel;
    if (currentId >= totalCount) {
      return null;
    }

    const nextId = currentId + 1;
    if (activeAdventure === ADVENTURES.SECRET) {
      if (!secretProgression.isUnlocked() || !secretProgression.isChamberUnlocked(nextId)) {
        unlockNotice = 'Complete the previous Secret Chamber to unlock this chamber.';
        notifyStateChange();
        return null;
      }
    } else if (!progression.isLevelUnlocked(nextId)) {
      unlockNotice = 'Complete the previous level to unlock this level.';
      notifyStateChange();
      return null;
    }

    isTransitioningLevel = true;
    try {
      return loadLevel(nextId, activeAdventure);
    } finally {
      isTransitioningLevel = false;
    }
  }

  function togglePause() {
    if (
      state.status === 'completed' ||
      state.status === 'timeout' ||
      celebrationState?.active ||
      transitionState?.active
    ) {
      return state.status;
    }
    if (typeof options.canPause === 'function' && !options.canPause()) {
      return state.status;
    }
    state.status = state.status === 'playing' ? 'paused' : 'playing';
    render(0);
    notifyStateChange();
    return state.status;
  }

  const inputUnsubscribers = [];
  if (input) {
    inputUnsubscribers.push(
      input.on('reflector:select', ({ x, y }) => {
        if (!isInteractionAllowed()) return;
        const worldPt = canvasToWorldCoords(scene, x, y);
        selectReflectorAt(worldPt.x, worldPt.y);
      }),
      input.on('reflector:rotate', ({ direction }) => {
        if (!isInteractionAllowed()) return;
        rotateSelectedReflector(direction);
      }),
      input.on('move', ({ axis, direction }) => {
        if (!isInteractionAllowed()) return;
        if (axis === 'x') {
          rotateSelectedReflector(direction);
        }
      }),
      input.on('interact', (payload) => {
        if (!isInteractionAllowed()) return;
        if (payload?.source === 'mouse') {
          const worldPt = canvasToWorldCoords(scene, payload.x, payload.y);
          toggleEscapementAt(worldPt.x, worldPt.y);
          return;
        }
        cycleSelectedReflector();
      }),
      input.on('pause', togglePause),
      input.on('restart', () => {
        if (!isInteractionAllowed()) return;
        resetLevel();
      })
    );
  }

  function start(raf = globalThis.requestAnimationFrame) {
    if (running || typeof raf !== 'function') {
      return;
    }

    running = true;
    startTimeMs = null;
    lastFrameTimeMs = null;

    const tick = (timestampMs) => {
      if (!running) {
        return;
      }
      if (startTimeMs === null) {
        startTimeMs = timestampMs;
        lastFrameTimeMs = timestampMs;
      }
      const dtSeconds = Math.min(0.1, Math.max(0, (timestampMs - lastFrameTimeMs) / 1000));
      lastFrameTimeMs = timestampMs;
      const elapsedSeconds = (timestampMs - startTimeMs) / 1000;

      const wasSequenceActive = Boolean(transitionState?.active || celebrationState?.active);
      for (const listener of [...frameTickListeners]) {
        listener(dtSeconds, elapsedSeconds);
      }

      if (!wasSequenceActive && !transitionState?.active && !celebrationState?.active) {
        update(dtSeconds);
      }
      render(elapsedSeconds);
      if (running) {
        rafId = raf(tick);
      }
    };

    rafId = raf(tick);
  }

  function stop(caf = globalThis.cancelAnimationFrame) {
    running = false;
    if (rafId !== null && typeof caf === 'function') {
      caf(rafId);
    }
    rafId = null;
  }

  function destroy(caf = globalThis.cancelAnimationFrame) {
    stop(caf);
    for (const unsub of inputUnsubscribers) {
      unsub();
    }
    inputUnsubscribers.length = 0;
    stateListeners.clear();
    completionListeners.clear();
    secretUnlockListeners.clear();
    collisionListeners.clear();
    audioListeners.clear();
    frameTickListeners.clear();
    timeoutListeners.clear();
    celebrationState = null;
    transitionState = null;
    input?.destroy();
  }

  function setCelebrationState(nextCelebrationState) {
    celebrationState = nextCelebrationState ? { ...nextCelebrationState } : null;
  }

  function setTransitionState(nextTransitionState) {
    transitionState = nextTransitionState ? { ...nextTransitionState } : null;
  }

  function onFrameTick(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    frameTickListeners.add(listener);
    return () => frameTickListeners.delete(listener);
  }

  function onAudioEvent(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    audioListeners.add(listener);
    return () => audioListeners.delete(listener);
  }

  function onStateChange(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    stateListeners.add(listener);
    return () => stateListeners.delete(listener);
  }

  function onLevelComplete(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    completionListeners.add(listener);
    return () => completionListeners.delete(listener);
  }

  function onSecretUnlocked(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    secretUnlockListeners.add(listener);
    return () => secretUnlockListeners.delete(listener);
  }

  function onHazardCollision(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    collisionListeners.add(listener);
    return () => collisionListeners.delete(listener);
  }

  function onTimeout(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    timeoutListeners.add(listener);
    return () => timeoutListeners.delete(listener);
  }

  const initialTrace = render(0);

  return {
    canvas,
    ctx,
    state,
    scene,
    input,
    levelManager,
    secretLevelRegistry,
    progression,
    secretProgression,
    isSecretChambersUnlocked: () => secretProgression.isUnlocked(),
    getSecretUnlockNotification: () =>
      lastSecretUnlockNotification ? { ...lastSecretUnlockNotification } : null,
    getAccessDeniedReason: () => accessDeniedReason,
    getActiveLevel,
    getActiveEscapements,
    getUnlockNotice: () => unlockNotice,
    getSelectedReflector,
    getSelectedReflectorId: () => selectedReflectorId,
    getHazardCollision: () => evaluateCollisions(),
    selectReflectorAt,
    cycleSelectedReflector,
    rotateSelectedReflector,
    toggleEscapementAt,
    togglePause,
    loadLevel,
    enterSecretChambers,
    resetLevel,
    resetGame,
    requestResetGame,
    getAvailableResetChoices,
    getNextLevelUiState,
    goToNextLevel,
    update,
    getLastTrace: () => lastTrace ?? initialTrace,
    getGravityState: () => getGravityState(state),
    getTimerState,
    performAction,
    onStateChange,
    onLevelComplete,
    onSecretUnlocked,
    onHazardCollision,
    onAudioEvent,
    onFrameTick,
    onTimeout,
    setCelebrationState,
    getCelebrationState: () => (celebrationState ? { ...celebrationState } : null),
    setTransitionState,
    getTransitionState: () => (transitionState ? { ...transitionState } : null),
    render,
    start,
    stop,
    destroy,
  };
}

function bindInputUiFeedback(input) {
  if (!input) {
    return () => {};
  }

  const cursorEl = document.getElementById('hud-cursor');
  const signalEl = document.getElementById('hud-input-signal');
  const keyBadges = [...document.querySelectorAll('.controls-bar kbd[data-key]')];

  const syncUi = (feedback) => {
    if (cursorEl) {
      cursorEl.textContent = feedback.mouse.inside
        ? `${Math.round(feedback.mouse.x)}, ${Math.round(feedback.mouse.y)}`
        : '—';
    }
    if (signalEl) {
      signalEl.textContent = feedback.lastSignal;
    }

    const pressed = new Set(feedback.pressedKeys);
    for (const badge of keyBadges) {
      const keys = badge.dataset.key.split(',');
      const isMouseDown = keys.includes('MouseLeft') && feedback.mouse.isDown;
      const isKeyActive = keys.some((code) => pressed.has(code));
      badge.classList.toggle('is-active', isKeyActive || isMouseDown);
    }
  };

  syncUi(input.getFeedbackState());
  return input.on('feedback', syncUi);
}

function bindGravityHudFeedback(game) {
  const levelEl = document.getElementById('hud-level');
  const difficultyEl = document.getElementById('hud-difficulty');
  const actionsEl = document.getElementById('hud-actions');
  const gravityEl = document.getElementById('hud-gravity');
  const rotationsEl = document.getElementById('hud-rotations');
  const statusEl = document.getElementById('hud-status');
  const timerChipEl = document.getElementById('hud-timer-chip');
  const timerEl = document.getElementById('hud-timer');
  const selectedEl = document.getElementById('hud-selected');
  const objectiveEl = document.getElementById('hud-objective');
  const unlockNoticeEl = document.getElementById('hud-unlock-notice');
  const completionControlsEl = document.getElementById('completion-controls');
  const nextLevelBtnEl = document.getElementById('btn-next-level');
  const nextLevelLabelEl = document.getElementById('next-level-label');
  const gameCompletedBadgeEl = document.getElementById('game-completed-badge');
  const victoryMenuBtnEl = document.getElementById('btn-victory-menu');
  const slotsContainerEl = document.querySelector('.hud-reserved-slots');
  const levelBtns = [...document.querySelectorAll('.hud-level-switch .hud-level-btn[data-level]')];
  const menuLevelCards = [...document.querySelectorAll('.main-menu-levels .menu-level-card[data-menu-level]')];
  const startGameBtnEl = document.getElementById('btn-start-game');
  const rotateCcwBtnEl = document.getElementById('btn-rotate-ccw');
  const rotateCwBtnEl = document.getElementById('btn-rotate-cw');
  const cycleMirrorBtnEl = document.getElementById('btn-cycle-mirror');
  const pauseBtnEl = document.getElementById('btn-pause');

  const formatStatus = (raw) => {
    if (!raw) return 'Playing';
    if (raw === 'completed') return 'Completed';
    if (raw === 'timeout') return "Time's Up";
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  };

  const getObjectiveText = (activeLevel) => {
    if (!activeLevel) {
      return 'Illuminate the solar collector to complete the chamber.';
    }
    if (activeLevel.masterMechanism) {
      const m = activeLevel.masterMechanism;
      const esc = activeLevel.escapements?.[0];
      const escLabel = esc?.state === 'exit-released' ? 'Open' : 'Locked';
      return `Sync Beam, Pallet (${escLabel}), UP Gravity & Seal (${m.metCount}/${m.totalCount}).`;
    }
    if (activeLevel.escapements?.length) {
      const esc = activeLevel.escapements[0];
      const escLabel = esc?.state === 'exit-released' ? 'Open' : 'Locked';
      return `Open PALLET (${escLabel}) and align all 4 mirrors to light SOLAR.`;
    }
    if (activeLevel.id === 4) {
      return 'Align all 4 mirrors across rotating 4-direction gravity.';
    }
    if (activeLevel.id === 2) {
      return 'Align 3 mirrors while avoiding moving mainspring coils.';
    }
    return 'Rotate mirrors to guide sunlight into the solar collector.';
  };

  const syncHud = (state, gravity, activeLevel = game.getActiveLevel()) => {
    if (levelEl && activeLevel) {
      levelEl.textContent = `${activeLevel.id} · ${activeLevel.name}`;
    }
    if (difficultyEl && activeLevel) {
      difficultyEl.textContent = activeLevel.difficulty;
    }
    if (actionsEl) {
      actionsEl.textContent = `${gravity.cycleActions}/${gravity.threshold} (${gravity.totalActions})`;
    }
    if (gravityEl) {
      gravityEl.textContent = `${gravity.angleDegrees}° · ${gravity.name}`;
    }
    if (rotationsEl) {
      rotationsEl.textContent = String(gravity.rotationCount);
    }
    if (statusEl) {
      statusEl.textContent = formatStatus(state.status);
      statusEl.classList.toggle('is-completed', state.status === 'completed');
    }
    const timerState = game.getTimerState?.() ?? null;
    if (timerChipEl) {
      timerChipEl.hidden = false;
      timerChipEl.classList.toggle('is-warning', timerState?.warningLevel === 'warning');
      timerChipEl.classList.toggle('is-critical', timerState?.warningLevel === 'critical');
    }
    if (timerEl && timerState) {
      timerEl.textContent = timerState.formatted ?? '00:00';
    }
    if (selectedEl) {
      const selected = game.getSelectedReflector();
      selectedEl.textContent = selected ? `Mirror ${selected.label ?? selected.id}` : 'None';
    }
    const isPlaying = state.status === 'playing';
    const hasSelectedMirror = Boolean(game.getSelectedReflector());
    if (rotateCcwBtnEl) {
      rotateCcwBtnEl.disabled = !isPlaying || !hasSelectedMirror;
    }
    if (rotateCwBtnEl) {
      rotateCwBtnEl.disabled = !isPlaying || !hasSelectedMirror;
    }
    if (cycleMirrorBtnEl) {
      cycleMirrorBtnEl.disabled = !isPlaying;
    }
    const isTransitioning = Boolean(
      game.getTransitionState?.()?.active || game.getCelebrationState?.()?.active
    );
    if (pauseBtnEl) {
      pauseBtnEl.disabled =
        isTransitioning || state.status === 'completed' || state.status === 'timeout';
      pauseBtnEl.textContent = state.status === 'paused' ? 'Resume' : 'Pause';
    }
    if (objectiveEl) {
      objectiveEl.textContent = getObjectiveText(activeLevel);
    }

    for (const btn of levelBtns) {
      const btnLevel = Number(btn.dataset.level);
      const unlocked = game.progression.isLevelUnlocked(btnLevel);
      const completed = game.progression.isLevelCompleted(btnLevel);
      const isCurrent = btnLevel === activeLevel?.id;

      btn.disabled = !unlocked;
      btn.setAttribute('aria-disabled', String(!unlocked));
      btn.classList.toggle('is-locked', !unlocked);
      btn.classList.toggle('is-completed', completed);
      btn.classList.toggle('is-active', isCurrent);
      btn.title = unlocked
        ? `Enter Level ${btnLevel}`
        : 'Complete the previous level to unlock this level.';
      btn.textContent = unlocked ? (completed ? `✓ ${btnLevel}` : `${btnLevel}`) : `🔒 ${btnLevel}`;
    }

    for (const card of menuLevelCards) {
      const cardLevel = Number(card.dataset.menuLevel);
      const unlocked = game.progression.isLevelUnlocked(cardLevel);
      const completed = game.progression.isLevelCompleted(cardLevel);
      const isCurrent = cardLevel === activeLevel?.id;
      card.disabled = !unlocked;
      card.setAttribute('aria-disabled', String(!unlocked));
      card.classList.toggle('is-locked', !unlocked);
      card.classList.toggle('is-completed', completed);
      card.classList.toggle('is-active', isCurrent);
      const numEl = card.querySelector('.menu-level-num');
      if (numEl) {
        numEl.textContent = unlocked
          ? completed
            ? `✓ Chamber ${cardLevel}`
            : `Chamber ${cardLevel}`
          : `🔒 Chamber ${cardLevel}`;
      }
    }

    if (startGameBtnEl) {
      const highest = game.progression.getHighestUnlockedLevel();
      startGameBtnEl.textContent =
        highest > 1 ? `Continue Chamber ${highest}` : 'Start Chamber 1';
    }

    if (unlockNoticeEl) {
      const notice = game.getUnlockNotice?.();
      if (notice) {
        unlockNoticeEl.textContent = notice;
        unlockNoticeEl.classList.add('is-highlight');
      } else if (game.progression.getHighestUnlockedLevel() < TOTAL_LEVELS) {
        unlockNoticeEl.textContent = 'Complete the previous level to unlock locked chambers.';
        unlockNoticeEl.classList.remove('is-highlight');
      } else {
        unlockNoticeEl.textContent = 'All 5 chambers unlocked.';
        unlockNoticeEl.classList.remove('is-highlight');
      }
    }

    const nextUi = game.getNextLevelUiState();
    const isTransitionBlocked = Boolean(
      game.getTransitionState?.()?.active || game.getCelebrationState?.()?.active
    );
    if (completionControlsEl) {
      completionControlsEl.hidden = !nextUi.visible || isTransitionBlocked;
    }
    if (nextLevelBtnEl) {
      nextLevelBtnEl.hidden = !nextUi.showNextButton || isTransitionBlocked;
      nextLevelBtnEl.disabled = !nextUi.showNextButton || isTransitionBlocked;
      nextLevelBtnEl.textContent = nextUi.buttonText;
    }
    if (nextLevelLabelEl) {
      nextLevelLabelEl.hidden = !nextUi.showNextButton || isTransitionBlocked;
      nextLevelLabelEl.textContent = nextUi.nextLabel;
    }
    if (gameCompletedBadgeEl) {
      gameCompletedBadgeEl.hidden = !nextUi.showGameCompleted || isTransitionBlocked;
      gameCompletedBadgeEl.textContent = nextUi.gameCompletedText;
    }
    if (victoryMenuBtnEl) {
      victoryMenuBtnEl.hidden = !nextUi.showGameCompleted || isTransitionBlocked;
    }

    const trace = game.getLastTrace?.();
    const activeReceivers = (activeLevel?.receivers ?? []).filter((r) => r && r.active);
    if (slotsContainerEl && activeReceivers.length > 0) {
      if (slotsContainerEl.children.length !== activeReceivers.length) {
        slotsContainerEl.innerHTML = activeReceivers
          .map(() => '<span class="receiver-slot"></span>')
          .join('');
      }
      const hitSet = new Set(trace?.illuminatedReceiverIds ?? []);
      [...slotsContainerEl.children].forEach((slot, idx) => {
        const rec = activeReceivers[idx];
        slot.classList.toggle('is-illuminated', Boolean(rec && hitSet.has(rec.id)));
      });
    }
  };

  syncHud(game.state, game.getGravityState(), game.getActiveLevel());
  return game.onStateChange(syncHud);
}

/**
 * Binds Starting Page, How To Play, and Main Menu back-navigation listeners cleanly
 * without creating duplicate listeners or extra animation loops.
 */
export function bindStartPageNavigation({
  startingPageOverlayEl = null,
  startingPageHomeEl = null,
  howToPlayPanelEl = null,
  mainMenuOverlayEl = null,
  playGameBtn = null,
  howToPlayBtn = null,
  howToPlayBackBtn = null,
  backToStartBtn = null,
  startGameBtn = null,
} = {}) {
  const showHomeView = () => {
    if (startingPageHomeEl) {
      startingPageHomeEl.hidden = false;
    }
    if (howToPlayPanelEl) {
      howToPlayPanelEl.hidden = true;
    }
  };

  const openStartingPage = () => {
    showHomeView();
    if (mainMenuOverlayEl) {
      mainMenuOverlayEl.hidden = true;
    }
    if (startingPageOverlayEl) {
      startingPageOverlayEl.hidden = false;
    }
    playGameBtn?.focus?.();
  };

  const closeStartingPage = () => {
    showHomeView();
    if (startingPageOverlayEl) {
      startingPageOverlayEl.hidden = true;
    }
  };

  const openMainMenu = () => {
    if (startingPageOverlayEl) {
      startingPageOverlayEl.hidden = true;
    }
    if (mainMenuOverlayEl) {
      mainMenuOverlayEl.hidden = false;
      startGameBtn?.focus?.();
    }
  };

  const closeMainMenu = () => {
    if (mainMenuOverlayEl) {
      mainMenuOverlayEl.hidden = true;
    }
  };

  const showHowToPlay = () => {
    if (startingPageHomeEl) {
      startingPageHomeEl.hidden = true;
    }
    if (howToPlayPanelEl) {
      howToPlayPanelEl.hidden = false;
    }
    howToPlayBackBtn?.focus?.();
  };

  const hideHowToPlay = () => {
    showHomeView();
    howToPlayBtn?.focus?.();
  };

  const onPlayGameClick = () => {
    closeStartingPage();
    openMainMenu();
  };

  const onHowToPlayClick = () => {
    showHowToPlay();
  };

  const onHowToPlayBackClick = () => {
    hideHowToPlay();
  };

  const onBackToStartClick = () => {
    closeMainMenu();
    openStartingPage();
  };

  playGameBtn?.addEventListener('click', onPlayGameClick);
  howToPlayBtn?.addEventListener('click', onHowToPlayClick);
  howToPlayBackBtn?.addEventListener('click', onHowToPlayBackClick);
  backToStartBtn?.addEventListener('click', onBackToStartClick);

  const destroy = () => {
    playGameBtn?.removeEventListener('click', onPlayGameClick);
    howToPlayBtn?.removeEventListener('click', onHowToPlayClick);
    howToPlayBackBtn?.removeEventListener('click', onHowToPlayBackClick);
    backToStartBtn?.removeEventListener('click', onBackToStartClick);
  };

  return {
    openStartingPage,
    closeStartingPage,
    openMainMenu,
    closeMainMenu,
    showHowToPlay,
    hideHowToPlay,
    destroy,
  };
}

/**
 * Connects an audio manager to game events, navigation/pause state transitions,
 * browser autoplay unlocking, button SFX, and volume/mute UI controls.
 */
export function bindAudioController({
  game,
  audio,
  target = globalThis.window,
  doc = globalThis.document,
  isMenuActive = () => false,
  muteButtons = [],
  musicVolumeEl = null,
  sfxVolumeEl = null,
  musicValueEl = null,
  sfxValueEl = null,
} = {}) {
  if (!game || !audio) {
    return { syncAudioMode: () => {}, destroy: () => {} };
  }

  let unlockedListenerBound = true;

  const syncAudioMode = () => {
    const menuActive = Boolean(isMenuActive());
    audio.setMusicMode(menuActive ? 'menu' : 'gameplay');
    audio.setPaused(
      !menuActive && (game.state.status === 'paused' || game.state.status === 'timeout')
    );
  };

  const syncAudioUi = (settings = audio.getSettings()) => {
    for (const btn of muteButtons) {
      if (!btn) continue;
      const isStartBtn = btn.id === 'btn-start-audio-mute';
      btn.textContent = settings.muted
        ? isStartBtn
          ? 'Sound: Muted'
          : 'Muted'
        : isStartBtn
          ? 'Sound: On'
          : 'Sound On';
      btn.setAttribute('aria-pressed', String(settings.muted));
      btn.classList.toggle('is-muted', settings.muted);
    }
    const musicPct = String(Math.round(settings.musicVolume * 100));
    const sfxPct = String(Math.round(settings.sfxVolume * 100));
    if (musicVolumeEl) {
      musicVolumeEl.value = musicPct;
    }
    if (sfxVolumeEl) {
      sfxVolumeEl.value = sfxPct;
    }
    if (musicValueEl) {
      musicValueEl.textContent = `${musicPct}%`;
    }
    if (sfxValueEl) {
      sfxValueEl.textContent = `${sfxPct}%`;
    }
  };

  const onFirstGesture = () => {
    audio.unlock();
    syncAudioMode();
    if (unlockedListenerBound && target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('pointerdown', onFirstGesture);
      target.removeEventListener('keydown', onFirstGesture);
      unlockedListenerBound = false;
    }
  };

  const onButtonClick = (event) => {
    const button = event?.target?.closest?.('button');
    if (!button || button.disabled) {
      return;
    }
    audio.unlock();
    audio.playSfx('click');
    syncAudioMode();
  };

  const onMuteClick = () => {
    audio.unlock();
    const muted = audio.toggleMuted();
    if (!muted) {
      audio.playSfx('click');
    }
    syncAudioMode();
  };

  const onMusicVolumeInput = (event) => {
    audio.unlock();
    const val = Number(event?.target?.value ?? 45) / 100;
    audio.setMusicVolume(val);
    syncAudioMode();
  };

  const onSfxVolumeInput = (event) => {
    audio.unlock();
    const val = Number(event?.target?.value ?? 65) / 100;
    audio.setSfxVolume(val);
  };

  const onVisibilityChange = () => {
    audio.handleVisibilityChange(Boolean(doc?.hidden));
  };

  if (target && typeof target.addEventListener === 'function') {
    target.addEventListener('pointerdown', onFirstGesture, { passive: true });
    target.addEventListener('keydown', onFirstGesture);
  }
  doc?.addEventListener?.('click', onButtonClick);
  doc?.addEventListener?.('visibilitychange', onVisibilityChange);

  for (const btn of muteButtons) {
    btn?.addEventListener?.('click', onMuteClick);
  }
  musicVolumeEl?.addEventListener?.('input', onMusicVolumeInput);
  sfxVolumeEl?.addEventListener?.('input', onSfxVolumeInput);

  const unsubSettings = audio.onSettingsChange(syncAudioUi);
  const unsubState = game.onStateChange(() => {
    syncAudioMode();
  });
  const unsubAudioEvent = game.onAudioEvent((ev) => {
    if (!ev?.type) return;
    audio.playSfx(ev.type);
  });
  const unsubCollision = game.onHazardCollision(() => {
    audio.playSfx('collision');
  });
  const unsubComplete = game.onLevelComplete((payload) => {
    const isFinal =
      Boolean(payload?.progressionResult?.gameCompleted) ||
      (payload?.level?.id ?? 0) >= TOTAL_LEVELS;
    audio.playSfx(isFinal ? 'gameComplete' : 'levelComplete');
  });

  syncAudioUi();
  syncAudioMode();

  const destroy = () => {
    if (unlockedListenerBound && target && typeof target.removeEventListener === 'function') {
      target.removeEventListener('pointerdown', onFirstGesture);
      target.removeEventListener('keydown', onFirstGesture);
      unlockedListenerBound = false;
    }
    doc?.removeEventListener?.('click', onButtonClick);
    doc?.removeEventListener?.('visibilitychange', onVisibilityChange);
    for (const btn of muteButtons) {
      btn?.removeEventListener?.('click', onMuteClick);
    }
    musicVolumeEl?.removeEventListener?.('input', onMusicVolumeInput);
    sfxVolumeEl?.removeEventListener?.('input', onSfxVolumeInput);
    unsubSettings();
    unsubState();
    unsubAudioEvent();
    unsubCollision();
    unsubComplete();
    audio.destroy();
  };

  return {
    syncAudioMode,
    syncAudioUi,
    destroy,
  };
}

/**
 * Connects achievement tracking, localStorage persistence (independent of
 * level progression reset), queued unlock notifications, and the Main Menu
 * Achievements overlay screen.
 */
export function bindAchievementsController({
  game,
  achievements,
  achievementsOverlayEl = null,
  mainMenuOverlayEl = null,
  openAchievementsBtn = null,
  backFromAchievementsBtn = null,
  listEl = null,
  summaryEl = null,
  toastEl = null,
  toastBadgeEl = null,
  toastTitleEl = null,
  toastDescEl = null,
  toastDurationMs = 2600,
  isActiveGameplay = () => game?.state?.status === 'playing',
  setTimer = globalThis.setTimeout?.bind(globalThis),
  clearTimer = globalThis.clearTimeout?.bind(globalThis),
} = {}) {
  if (!game || !achievements) {
    return {
      openAchievements: () => {},
      closeAchievements: () => {},
      destroy: () => {},
    };
  }

  let destroyed = false;
  let activeToastTimer = null;
  const toastQueue = [];
  const toastKickerEl = toastEl?.querySelector?.('.achievement-toast-kicker') ?? null;

  const showNextToast = () => {
    if (destroyed || !toastEl) {
      return;
    }
    if (toastQueue.length === 0) {
      toastEl.hidden = true;
      activeToastTimer = null;
      return;
    }

    const next = toastQueue.shift();
    if (toastKickerEl) toastKickerEl.textContent = next.kicker ?? 'Achievement Unlocked';
    if (toastBadgeEl) toastBadgeEl.textContent = next.badge;
    if (toastTitleEl) toastTitleEl.textContent = next.title;
    if (toastDescEl) toastDescEl.textContent = next.description;
    toastEl.hidden = false;

    if (typeof setTimer === 'function') {
      activeToastTimer = setTimer(() => {
        activeToastTimer = null;
        showNextToast();
      }, toastDurationMs);
    }
  };

  const enqueueToast = (achievement) => {
    if (destroyed || !achievement || !toastEl) {
      return;
    }
    toastQueue.push(achievement);
    if (activeToastTimer === null && toastEl.hidden) {
      showNextToast();
    }
  };

  const escapeHtml = (str) =>
    String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');

  const renderAchievementsUi = (snapshot = achievements.getSnapshot()) => {
    if (openAchievementsBtn) {
      openAchievementsBtn.textContent = `Achievements (${snapshot.unlockedCount}/${snapshot.totalCount})`;
    }
    if (summaryEl) {
      summaryEl.textContent = `Unlocked ${snapshot.unlockedCount} of ${snapshot.totalCount} Horological Milestones`;
    }
    if (listEl) {
      listEl.innerHTML = snapshot.achievements
        .map(
          (item) => `
            <article class="achievement-card ${item.unlocked ? 'is-unlocked' : 'is-locked'}" role="listitem" data-achievement-id="${item.id}">
              <div class="achievement-badge" aria-hidden="true">${escapeHtml(item.badge)}</div>
              <div class="achievement-meta">
                <strong class="achievement-title">${escapeHtml(item.title)}</strong>
                <span class="achievement-desc">${escapeHtml(item.description)}</span>
                <span class="achievement-state">${item.unlocked ? 'Unlocked' : 'Locked'}</span>
              </div>
            </article>
          `
        )
        .join('');
    }
  };

  const openAchievements = () => {
    renderAchievementsUi();
    if (mainMenuOverlayEl) {
      mainMenuOverlayEl.hidden = true;
    }
    if (achievementsOverlayEl) {
      achievementsOverlayEl.hidden = false;
    }
    backFromAchievementsBtn?.focus?.();
  };

  const closeAchievements = ({ returnToMenu = true } = {}) => {
    if (achievementsOverlayEl) {
      achievementsOverlayEl.hidden = true;
    }
    if (returnToMenu && mainMenuOverlayEl) {
      mainMenuOverlayEl.hidden = false;
      openAchievementsBtn?.focus?.();
    }
  };

  const onOpenClick = () => openAchievements();
  const onBackClick = () => closeAchievements({ returnToMenu: true });

  openAchievementsBtn?.addEventListener?.('click', onOpenClick);
  backFromAchievementsBtn?.addEventListener?.('click', onBackClick);

  achievements.syncFromProgression(game.progression.getSnapshot());
  renderAchievementsUi();

  const unsubUnlock = achievements.onUnlock((ach) => {
    enqueueToast(ach);
  });
  const unsubChange = achievements.onChange((snap) => {
    renderAchievementsUi(snap);
  });
  const unsubComplete = game.onLevelComplete((payload) => {
    const adventure = normalizeAdventure(payload?.adventure ?? payload?.level?.adventure);
    if (adventure !== ADVENTURES.MAIN) {
      return;
    }
    achievements.recordLevelCompletion({
      levelId: payload?.level?.id,
      illuminatedCount: payload?.trace?.illuminatedReceiverIds?.length ?? 0,
      progressionSnapshot: payload?.mainProgression ?? payload?.progression,
    });
    if (payload?.secretNewlyUnlocked) {
      enqueueToast({
        id: 'secret_chambers_unlocked',
        kicker: 'Bonus Adventure',
        badge: '🗝',
        title: SECRET_UNLOCK_NOTIFICATION_TITLE,
        description: 'All 5 Main Chambers completed. Secret Chambers is now unlocked.',
      });
    }
  });
  const unsubState = game.onStateChange((state, gravity) => {
    if (
      normalizeAdventure(state?.adventure) === ADVENTURES.MAIN &&
      state?.status === 'playing' &&
      isActiveGameplay()
    ) {
      achievements.recordGravityDirection(gravity?.direction);
    }
  });
  const unsubAudioEvt = game.onAudioEvent((ev) => {
    if (
      normalizeAdventure(game.state?.adventure) === ADVENTURES.MAIN &&
      ev?.type === 'gravity' &&
      Number.isInteger(ev.direction)
    ) {
      achievements.recordGravityDirection(ev.direction);
    }
  });

  const destroy = () => {
    destroyed = true;
    if (activeToastTimer !== null && typeof clearTimer === 'function') {
      clearTimer(activeToastTimer);
    }
    activeToastTimer = null;
    toastQueue.length = 0;
    openAchievementsBtn?.removeEventListener?.('click', onOpenClick);
    backFromAchievementsBtn?.removeEventListener?.('click', onBackClick);
    unsubUnlock();
    unsubChange();
    unsubComplete();
    unsubState();
    unsubAudioEvt();
    achievements.destroy();
  };

  return {
    openAchievements,
    closeAchievements,
    renderAchievementsUi,
    destroy,
  };
}

/**
 * Binds floating Settings popup and collapsible Mechanism Telemetry drawer
 * without introducing duplicate listeners or affecting canvas geometry.
 */
export function bindFloatingPanelsController({
  settingsOverlayEl = null,
  openSettingsBtn = null,
  closeSettingsBtn = null,
  telemetryPanelEl = null,
  toggleTelemetryBtn = null,
  closeTelemetryBtn = null,
} = {}) {
  const openSettings = () => {
    if (settingsOverlayEl) {
      settingsOverlayEl.hidden = false;
      closeSettingsBtn?.focus?.();
    }
  };

  const closeSettings = () => {
    if (settingsOverlayEl) {
      settingsOverlayEl.hidden = true;
      openSettingsBtn?.focus?.();
    }
  };

  const setTelemetryOpen = (open) => {
    const nextOpen = Boolean(open);
    if (telemetryPanelEl) {
      telemetryPanelEl.hidden = !nextOpen;
    }
    toggleTelemetryBtn?.setAttribute?.('aria-expanded', String(nextOpen));
    if (nextOpen) {
      closeTelemetryBtn?.focus?.();
    }
  };

  const toggleTelemetry = () => {
    const isCurrentlyOpen = Boolean(telemetryPanelEl && !telemetryPanelEl.hidden);
    setTelemetryOpen(!isCurrentlyOpen);
  };

  const onSettingsOpenClick = () => openSettings();
  const onSettingsCloseClick = () => closeSettings();
  const onSettingsBackdropClick = (event) => {
    if (event?.target === settingsOverlayEl) {
      closeSettings();
    }
  };
  const onTelemetryToggleClick = () => toggleTelemetry();
  const onTelemetryCloseClick = () => {
    setTelemetryOpen(false);
    toggleTelemetryBtn?.focus?.();
  };

  openSettingsBtn?.addEventListener?.('click', onSettingsOpenClick);
  closeSettingsBtn?.addEventListener?.('click', onSettingsCloseClick);
  settingsOverlayEl?.addEventListener?.('click', onSettingsBackdropClick);
  toggleTelemetryBtn?.addEventListener?.('click', onTelemetryToggleClick);
  closeTelemetryBtn?.addEventListener?.('click', onTelemetryCloseClick);

  const destroy = () => {
    openSettingsBtn?.removeEventListener?.('click', onSettingsOpenClick);
    closeSettingsBtn?.removeEventListener?.('click', onSettingsCloseClick);
    settingsOverlayEl?.removeEventListener?.('click', onSettingsBackdropClick);
    toggleTelemetryBtn?.removeEventListener?.('click', onTelemetryToggleClick);
    closeTelemetryBtn?.removeEventListener?.('click', onTelemetryCloseClick);
  };

  return {
    openSettings,
    closeSettings,
    setTelemetryOpen,
    toggleTelemetry,
    destroy,
  };
}

/**
 * Coordinates the post-completion sequence upon level completion:
 * 1) Plays lightweight party-popper confetti + golden sparkles celebration once per completion.
 * 2) Runs mandatory timed cinematic transition (2–3s) automatically (no skip).
 * 3) Loads the next level (1–4) or reveals the GAME COMPLETED screen (Level 5) after both finish.
 */
export function bindLevelTransitionController({
  game,
  transition = createLevelTransitionController(),
  celebration = createCelebrationController(),
  transitionOverlayEl = null,
  eyebrowEl = null,
  levelNumEl = null,
  levelNameEl = null,
  levelDifficultyEl = null,
  progressBarEl = null,
  completionControlsEl = null,
  nextLevelBtn = null,
  restartBtn = null,
  resetGameBtn = null,
  pauseBtn = null,
  mainMenuBtn = null,
  telemetryBtn = null,
  settingsBtn = null,
  autoStartOnComplete = true,
  onStateSync = null,
} = {}) {
  if (!game || !transition) {
    return {
      startCompletionTransition: () => false,
      cancel: () => {},
      isCelebrating: () => false,
      isTransitioning: () => false,
      destroy: () => {},
    };
  }

  let playedCompletionForCurrentSolve = false;

  const setControlsLocked = (locked) => {
    const isLocked = Boolean(locked);
    if (nextLevelBtn) {
      nextLevelBtn.disabled = isLocked;
    }
    if (restartBtn) {
      restartBtn.disabled = isLocked;
    }
    if (resetGameBtn) {
      resetGameBtn.disabled = isLocked;
    }
    if (mainMenuBtn) {
      mainMenuBtn.disabled = isLocked;
    }
    if (telemetryBtn) {
      telemetryBtn.disabled = isLocked;
    }
    if (settingsBtn) {
      settingsBtn.disabled = isLocked;
    }
    if (pauseBtn) {
      pauseBtn.disabled =
        isLocked || game.state?.status === 'completed' || game.state?.status === 'timeout';
    }
  };

  const updateProgressUi = (tState) => {
    if (progressBarEl) {
      const p = Math.max(0, Math.min(1, tState?.progress ?? 0));
      progressBarEl.style.transform = `scaleX(${p.toFixed(4)})`;
    }
  };

  const finishVisualTransition = ({ nextLevelId = null, canceled = false } = {}) => {
    if (transitionOverlayEl) {
      transitionOverlayEl.hidden = true;
    }
    updateProgressUi({ progress: 0 });
    game.setCelebrationState?.(null);
    game.setTransitionState?.(null);

    if (!canceled && nextLevelId) {
      game.goToNextLevel?.();
    } else if (!canceled) {
      if (completionControlsEl && game.getNextLevelUiState?.().visible) {
        completionControlsEl.hidden = false;
      }
      game.render?.(0);
    }

    setControlsLocked(false);
    onStateSync?.();
  };

  const cancel = () => {
    celebration?.cancel?.();
    transition.cancel();
    playedCompletionForCurrentSolve = false;
    finishVisualTransition({ canceled: true });
  };

  const beginBridgeTransition = ({ meta, targetNextId }) => {
    if (transition.isActive()) {
      return false;
    }
    updateProgressUi({ progress: 0 });
    setControlsLocked(true);
    if (transitionOverlayEl) {
      transitionOverlayEl.hidden = false;
    }

    const started = transition.start({
      nextLevel: meta,
      onComplete: () => {
        finishVisualTransition({ nextLevelId: targetNextId });
      },
      onError: () => {
        finishVisualTransition({ canceled: true });
      },
    });

    if (!started) {
      finishVisualTransition({ nextLevelId: targetNextId });
      return false;
    }

    game.setTransitionState?.(transition.getState());
    game.render?.(0);
    onStateSync?.();
    return true;
  };

  const startCompletionTransition = () => {
    if (
      transition.isActive() ||
      celebration?.isActive?.() ||
      game.state?.status !== 'completed' ||
      playedCompletionForCurrentSolve
    ) {
      return false;
    }

    const nextUi = game.getNextLevelUiState?.();
    const isFinalLevel = Boolean(nextUi?.showGameCompleted) || !nextUi?.nextLevel;

    let meta;
    if (!isFinalLevel) {
      const activeAdventure = normalizeAdventure(game.state?.adventure);
      const isUnlockedNext =
        activeAdventure === ADVENTURES.SECRET
          ? game.secretProgression?.isChamberUnlocked?.(nextUi.nextLevel)
          : game.progression?.isLevelUnlocked?.(nextUi.nextLevel);
      if (!isUnlockedNext) {
        return false;
      }
      meta =
        (activeAdventure === ADVENTURES.SECRET
          ? game.secretLevelRegistry?.getChamberMetadata?.(nextUi.nextLevel)
          : game.levelManager?.getLevelMetadata?.(nextUi.nextLevel)) ?? {
          id: nextUi.nextLevel,
          name: `Chamber ${nextUi.nextLevel}`,
          difficulty: 'Standard',
          isFinal: false,
        };
      if (eyebrowEl) {
        eyebrowEl.textContent = 'CALIBER ENGAGING';
      }
      if (levelNumEl) {
        levelNumEl.textContent = `Level ${meta.id}`;
      }
      if (levelNameEl) {
        levelNameEl.textContent = meta.name || `Chamber ${meta.id}`;
      }
      if (levelDifficultyEl) {
        levelDifficultyEl.textContent = `Difficulty · ${meta.difficulty || 'Standard'}`;
      }
    } else {
      const active = game.getActiveLevel?.();
      meta = {
        id: active?.id ?? TOTAL_LEVELS,
        name: active?.name ?? 'The Horological Masterpiece',
        difficulty: active?.difficulty ?? 'Final',
        isFinal: true,
      };
      if (eyebrowEl) {
        eyebrowEl.textContent = 'CHRONOMETER MASTERED';
      }
      if (levelNumEl) {
        levelNumEl.textContent = `Level ${meta.id} Complete`;
      }
      if (levelNameEl) {
        levelNameEl.textContent = meta.name;
      }
      if (levelDifficultyEl) {
        levelDifficultyEl.textContent = 'All 5 Chambers Harmonized';
      }
    }

    playedCompletionForCurrentSolve = true;
    const targetNextId = !isFinalLevel ? meta.id : null;

    if (completionControlsEl) {
      completionControlsEl.hidden = true;
    }
    setControlsLocked(true);

    if (celebration && typeof celebration.start === 'function') {
      const celStarted = celebration.start({
        final: isFinalLevel,
        scene: game.scene,
        width: game.canvas?.width,
        height: game.canvas?.height,
        onComplete: () => {
          game.setCelebrationState?.(null);
          beginBridgeTransition({ meta, targetNextId });
        },
      });
      if (celStarted) {
        game.setCelebrationState?.(celebration.getState());
        game.render?.(0);
        onStateSync?.();
        return true;
      }
    }

    return beginBridgeTransition({ meta, targetNextId });
  };

  const unsubscribeFrame =
    typeof game.onFrameTick === 'function'
      ? game.onFrameTick((dtSeconds) => {
          if (celebration?.isActive?.()) {
            const cState = celebration.step(dtSeconds);
            if (cState.active) {
              game.setCelebrationState?.(cState);
            }
            return;
          }
          if (!transition.isActive()) {
            return;
          }
          const nextState = transition.step(dtSeconds);
          if (nextState.active) {
            game.setTransitionState?.(nextState);
            updateProgressUi(nextState);
          }
        })
      : () => {};

  const unsubscribeState =
    typeof game.onStateChange === 'function'
      ? game.onStateChange((state) => {
          if (state?.status === 'playing') {
            playedCompletionForCurrentSolve = false;
          }
        })
      : () => {};

  const unsubscribeComplete =
    autoStartOnComplete && typeof game.onLevelComplete === 'function'
      ? game.onLevelComplete(() => {
          startCompletionTransition();
        })
      : () => {};

  const destroy = () => {
    unsubscribeComplete();
    unsubscribeState();
    unsubscribeFrame();
    cancel();
  };

  return {
    startCompletionTransition,
    cancel,
    isCelebrating: () => Boolean(celebration?.isActive?.()),
    isTransitioning: () => Boolean(transition.isActive() || celebration?.isActive?.()),
    destroy,
  };
}

/**
 * Connects the mandatory countdown TIME'S UP overlay (RETRY & MAIN MENU actions)
 * cleanly without extra timers or duplicate listeners.
 */
export function bindTimeChallengeController({
  game,
  timeoutOverlayEl = null,
  timeoutSubtitleEl = null,
  retryBtn = null,
  mainMenuBtn = null,
  onOpenMainMenu = null,
  onStateSync = null,
} = {}) {
  if (!game) {
    return {
      syncTimeoutOverlay: () => {},
      closeTimeoutOverlay: () => {},
      destroy: () => {},
    };
  }

  const closeTimeoutOverlay = () => {
    if (timeoutOverlayEl) {
      timeoutOverlayEl.hidden = true;
    }
  };

  const syncTimeoutOverlay = () => {
    if (!timeoutOverlayEl) {
      return;
    }
    const isTimeout = game.state?.status === 'timeout';
    if (!isTimeout) {
      timeoutOverlayEl.hidden = true;
      return;
    }
    const level = game.getActiveLevel?.();
    const timer = game.getTimerState?.();
    if (timeoutSubtitleEl) {
      const limitStr = formatCountdown(timer?.timeLimitSeconds ?? 0);
      timeoutSubtitleEl.textContent = level
        ? `Level ${level.id} · ${level.name} expired after ${limitStr}.`
        : 'The pocketwatch spring wound down before the chamber could be aligned.';
    }
    timeoutOverlayEl.hidden = false;
    retryBtn?.focus?.();
  };

  const onRetryClick = () => {
    closeTimeoutOverlay();
    game.resetLevel?.();
    onStateSync?.();
  };
  const onTimeoutMenuClick = () => {
    closeTimeoutOverlay();
    onOpenMainMenu?.();
    onStateSync?.();
  };

  retryBtn?.addEventListener?.('click', onRetryClick);
  mainMenuBtn?.addEventListener?.('click', onTimeoutMenuClick);

  const unsubTimeout =
    typeof game.onTimeout === 'function' ? game.onTimeout(() => syncTimeoutOverlay()) : () => {};
  const unsubState =
    typeof game.onStateChange === 'function'
      ? game.onStateChange(() => syncTimeoutOverlay())
      : () => {};

  syncTimeoutOverlay();

  const destroy = () => {
    retryBtn?.removeEventListener?.('click', onRetryClick);
    mainMenuBtn?.removeEventListener?.('click', onTimeoutMenuClick);
    unsubTimeout();
    unsubState();
    closeTimeoutOverlay();
  };

  return {
    syncTimeoutOverlay,
    closeTimeoutOverlay,
    destroy,
  };
}

/**
 * Connects the bottom-right RESET LEVEL button to a confirmation dialog
 * that restarts only the active level (and restores its full timer) while
 * preserving unlocked progression and achievements.
 */
export function bindResetLevelConfirmController({
  game,
  resetLevelBtn = null,
  dialogEl = null,
  bodyEl = null,
  confirmBtn = null,
  cancelBtn = null,
  isBlocked = () => false,
  onResetComplete = null,
} = {}) {
  if (!game) {
    return {
      openDialog: () => {},
      closeDialog: () => {},
      destroy: () => {},
    };
  }

  const closeDialog = () => {
    if (dialogEl) {
      dialogEl.hidden = true;
    }
  };

  const openDialog = () => {
    if (isBlocked()) {
      return;
    }
    if (!dialogEl) {
      game.resetLevel?.();
      onResetComplete?.();
      return;
    }
    const active = game.getActiveLevel?.();
    const timer = game.getTimerState?.();
    if (bodyEl && active) {
      const limitStr = formatCountdown(timer?.timeLimitSeconds ?? 0);
      bodyEl.textContent = `Restart Level ${active.id} (${active.name}) and restore its ${limitStr} countdown timer? Your saved progression and achievements remain intact.`;
    }
    dialogEl.hidden = false;
    cancelBtn?.focus?.();
  };

  const onResetLevelClick = () => openDialog();
  const onConfirmClick = () => {
    closeDialog();
    if (isBlocked()) {
      return;
    }
    game.resetLevel?.();
    onResetComplete?.();
  };
  const onCancelClick = () => {
    closeDialog();
    resetLevelBtn?.focus?.();
  };
  const onBackdropClick = (event) => {
    if (event?.target === dialogEl) {
      onCancelClick();
    }
  };

  resetLevelBtn?.addEventListener?.('click', onResetLevelClick);
  confirmBtn?.addEventListener?.('click', onConfirmClick);
  cancelBtn?.addEventListener?.('click', onCancelClick);
  dialogEl?.addEventListener?.('click', onBackdropClick);

  const destroy = () => {
    resetLevelBtn?.removeEventListener?.('click', onResetLevelClick);
    confirmBtn?.removeEventListener?.('click', onConfirmClick);
    cancelBtn?.removeEventListener?.('click', onCancelClick);
    dialogEl?.removeEventListener?.('click', onBackdropClick);
    closeDialog();
  };

  return {
    openDialog,
    closeDialog,
    destroy,
  };
}

/**
 * Connects the bottom-right RESET button to a two-step confirmation dialog
 * supporting independent resets for Main Adventure, Secret Chambers (when unlocked),
 * or Both adventures while never deleting unlocked achievements.
 */
export function bindResetGameController({
  game,
  resetGameBtn = null,
  dialogEl = null,
  titleEl = null,
  bodyEl = null,
  optionsStepEl = null,
  confirmStepEl = null,
  summaryEl = null,
  choiceMainBtn = null,
  choiceMainDescEl = null,
  choiceSecretBtn = null,
  choiceSecretDescEl = null,
  choiceBothBtn = null,
  choiceBothDescEl = null,
  cancelBtn = null,
  backBtn = null,
  confirmBtn = null,
  isBlocked = () => false,
  onBeforeOpen = null,
  onBeforeReset = null,
  onResetComplete = null,
} = {}) {
  if (!game) {
    return {
      openDialog: () => {},
      closeDialog: () => {},
      cancelDialog: () => {},
      getStep: () => 1,
      getPendingScope: () => null,
      destroy: () => {},
    };
  }

  let currentStep = 1;
  let pendingScope = null;

  const getStep2ConfirmationCopy = (scope, unlocked) => {
    if (scope === RESET_SCOPES.SECRET) {
      return {
        title: 'Confirm Reset Secret Chambers?',
        summary:
          'Reset Secret Chambers back to Chamber 1 and clear bonus chamber progress? Secret Chambers will remain unlocked, and your Main Adventure progress and achievements remain preserved.',
      };
    }
    if (scope === RESET_SCOPES.BOTH) {
      return {
        title: 'Confirm Reset Both Adventures?',
        summary: unlocked
          ? 'Reset both Main Adventure and Secret Chambers? Secret Chambers will lock again until all five Main Adventure levels are completed. Your unlocked achievements remain preserved.'
          : 'Reset all game progression to Level 1? Secret Chambers remains locked. Your unlocked achievements remain preserved.',
      };
    }
    return {
      title: 'Confirm Reset Main Adventure?',
      summary: unlocked
        ? 'Reset Main Adventure back to Level 1 and lock Main Levels 2–5? Your Secret Chambers unlock status, bonus progress, and achievements remain preserved.'
        : 'Reset Main Adventure back to Level 1 and lock Levels 2–5? Secret Chambers remains locked, and your unlocked achievements remain preserved.',
    };
  };

  const syncDialogUi = () => {
    const unlocked = Boolean(game.isSecretChambersUnlocked?.());

    if (choiceSecretBtn) {
      choiceSecretBtn.hidden = !unlocked;
      choiceSecretBtn.disabled = !unlocked;
      choiceSecretBtn.setAttribute?.('aria-disabled', String(!unlocked));
    }
    if (choiceMainDescEl) {
      choiceMainDescEl.textContent = unlocked
        ? 'Resets Main Adventure to Level 1. Preserves Secret Chambers unlock status and progress.'
        : 'Resets Main Adventure to Level 1. Secret Chambers remains locked.';
    }
    if (choiceSecretDescEl) {
      choiceSecretDescEl.textContent =
        'Resets Secret Chambers to Chamber 1. Preserves its unlocked status and Main Adventure progress.';
    }
    if (choiceBothDescEl) {
      choiceBothDescEl.textContent = unlocked
        ? 'Resets both adventures and locks Secret Chambers again until all five Main Adventure levels are completed.'
        : 'Resets all game progression. Secret Chambers remains locked.';
    }

    if (currentStep === 2 && pendingScope) {
      const copy = getStep2ConfirmationCopy(pendingScope, unlocked);
      if (titleEl) titleEl.textContent = copy.title;
      if (bodyEl) {
        bodyEl.textContent = 'Review carefully before confirming. Achievements remain preserved.';
      }
      if (summaryEl) summaryEl.textContent = copy.summary;
      if (optionsStepEl) optionsStepEl.hidden = true;
      if (confirmStepEl) confirmStepEl.hidden = false;
      return;
    }

    if (titleEl) titleEl.textContent = 'Reset Game Progress';
    if (bodyEl) {
      bodyEl.textContent =
        'Choose which progression to reset. Your unlocked achievements remain preserved and are never deleted.';
    }
    if (summaryEl) summaryEl.textContent = '';
    if (optionsStepEl) optionsStepEl.hidden = false;
    if (confirmStepEl) confirmStepEl.hidden = true;
  };

  const closeDialog = () => {
    currentStep = 1;
    pendingScope = null;
    if (dialogEl) {
      dialogEl.hidden = true;
    }
    syncDialogUi();
  };

  const openDialog = () => {
    if (isBlocked()) {
      return;
    }
    onBeforeOpen?.();
    if (!dialogEl) {
      const result = game.requestResetGame(() =>
        typeof globalThis.window?.confirm === 'function' &&
        globalThis.window.confirm(
          'Reset Main Adventure progression to Level 1? Unlocked achievements remain preserved.'
        )
          ? { confirmed: true, scope: RESET_SCOPES.MAIN }
          : false
      );
      if (result?.reset) {
        onResetComplete?.(result);
      }
      return;
    }
    currentStep = 1;
    pendingScope = null;
    syncDialogUi();
    dialogEl.hidden = false;
    cancelBtn?.focus?.();
  };

  const selectScope = (scope) => {
    if (isBlocked()) {
      return false;
    }
    if (scope === RESET_SCOPES.SECRET && !game.isSecretChambersUnlocked?.()) {
      return false;
    }
    if (
      scope !== RESET_SCOPES.MAIN &&
      scope !== RESET_SCOPES.SECRET &&
      scope !== RESET_SCOPES.BOTH
    ) {
      return false;
    }
    pendingScope = scope;
    currentStep = 2;
    syncDialogUi();
    backBtn?.focus?.();
    return true;
  };

  const onResetGameClick = () => openDialog();
  const onChoiceMainClick = () => selectScope(RESET_SCOPES.MAIN);
  const onChoiceSecretClick = () => selectScope(RESET_SCOPES.SECRET);
  const onChoiceBothClick = () => selectScope(RESET_SCOPES.BOTH);

  const onBackClick = () => {
    currentStep = 1;
    pendingScope = null;
    syncDialogUi();
    cancelBtn?.focus?.();
  };

  const onConfirmClick = () => {
    if (isBlocked()) {
      return;
    }
    if (currentStep !== 2 || !pendingScope) {
      return;
    }
    const confirmedScope = pendingScope;
    if (confirmedScope === RESET_SCOPES.SECRET && !game.isSecretChambersUnlocked?.()) {
      closeDialog();
      return;
    }
    onBeforeReset?.(confirmedScope);
    closeDialog();
    const result = game.requestResetGame(() => ({
      confirmed: true,
      scope: confirmedScope,
    }));
    if (result?.reset) {
      onResetComplete?.(result);
    }
  };

  const cancelDialog = () => {
    closeDialog();
    game.requestResetGame(() => false);
    resetGameBtn?.focus?.();
  };

  const onBackdropClick = (event) => {
    if (event?.target === dialogEl) {
      cancelDialog();
    }
  };

  resetGameBtn?.addEventListener?.('click', onResetGameClick);
  choiceMainBtn?.addEventListener?.('click', onChoiceMainClick);
  choiceSecretBtn?.addEventListener?.('click', onChoiceSecretClick);
  choiceBothBtn?.addEventListener?.('click', onChoiceBothClick);
  cancelBtn?.addEventListener?.('click', cancelDialog);
  backBtn?.addEventListener?.('click', onBackClick);
  confirmBtn?.addEventListener?.('click', onConfirmClick);
  dialogEl?.addEventListener?.('click', onBackdropClick);

  const destroy = () => {
    resetGameBtn?.removeEventListener?.('click', onResetGameClick);
    choiceMainBtn?.removeEventListener?.('click', onChoiceMainClick);
    choiceSecretBtn?.removeEventListener?.('click', onChoiceSecretClick);
    choiceBothBtn?.removeEventListener?.('click', onChoiceBothClick);
    cancelBtn?.removeEventListener?.('click', cancelDialog);
    backBtn?.removeEventListener?.('click', onBackClick);
    confirmBtn?.removeEventListener?.('click', onConfirmClick);
    dialogEl?.removeEventListener?.('click', onBackdropClick);
    closeDialog();
  };

  return {
    openDialog,
    closeDialog,
    cancelDialog,
    selectScope,
    getStep: () => currentStep,
    getPendingScope: () => pendingScope,
    destroy,
  };
}

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const bootstrapMainProgression = createProgressionManager();
  const bootstrapSecretProgression = createSecretProgressionManager();
  const launch = resolveLaunchRequest(params, {
    progression: bootstrapMainProgression,
    secretProgression: bootstrapSecretProgression,
  });

  const startingPageOverlayEl = document.getElementById('starting-page-overlay');
  const startingPageHomeEl = document.getElementById('starting-page-home');
  const howToPlayPanelEl = document.getElementById('how-to-play-panel');
  const mainMenuOverlayEl = document.getElementById('main-menu-overlay');
  const achievementsOverlayEl = document.getElementById('achievements-overlay');
  const settingsOverlayEl = document.getElementById('settings-overlay');
  const telemetryPanelEl = document.getElementById('telemetry-panel');
  const resetDialogEl = document.getElementById('reset-confirm-dialog');
  const resetDialogTitleEl = document.getElementById('reset-dialog-title');
  const resetDialogBodyEl = document.getElementById('reset-dialog-body');
  const resetStepOptionsEl = document.getElementById('reset-step-options');
  const resetStepConfirmEl = document.getElementById('reset-step-confirm');
  const resetConfirmSummaryEl = document.getElementById('reset-confirm-summary');
  const resetChoiceMainBtn = document.getElementById('btn-reset-choice-main');
  const resetChoiceMainDescEl = document.getElementById('reset-choice-main-desc');
  const resetChoiceSecretBtn = document.getElementById('btn-reset-choice-secret');
  const resetChoiceSecretDescEl = document.getElementById('reset-choice-secret-desc');
  const resetChoiceBothBtn = document.getElementById('btn-reset-choice-both');
  const resetChoiceBothDescEl = document.getElementById('reset-choice-both-desc');
  const resetStep2BackBtn = document.getElementById('btn-reset-step2-back');
  const resetLevelDialogEl = document.getElementById('reset-level-confirm-dialog');
  const resetLevelBodyEl = document.getElementById('reset-level-dialog-body');
  const confirmResetLevelBtn = document.getElementById('btn-confirm-reset-level');
  const cancelResetLevelBtn = document.getElementById('btn-cancel-reset-level');
  const timeoutOverlayEl = document.getElementById('timeout-overlay');
  const timeoutSubtitleEl = document.getElementById('timeout-subtitle');
  const timeoutRetryBtn = document.getElementById('btn-timeout-retry');
  const timeoutMenuBtn = document.getElementById('btn-timeout-menu');
  const transitionOverlayEl = document.getElementById('level-transition-overlay');
  const transitionEyebrowEl = document.getElementById('transition-eyebrow');
  const transitionLevelNumEl = document.getElementById('transition-level-num');
  const transitionLevelNameEl = document.getElementById('transition-level-name');
  const transitionLevelDifficultyEl = document.getElementById('transition-level-difficulty');
  const transitionProgressBarEl = document.querySelector('#level-transition-overlay .transition-progress-bar');
  const completionControlsEl = document.getElementById('completion-controls');
  const isOverlayClosed = () =>
    (startingPageOverlayEl ? startingPageOverlayEl.hidden : true) &&
    (mainMenuOverlayEl ? mainMenuOverlayEl.hidden : true) &&
    (achievementsOverlayEl ? achievementsOverlayEl.hidden : true) &&
    (settingsOverlayEl ? settingsOverlayEl.hidden : true) &&
    (resetDialogEl ? resetDialogEl.hidden : true) &&
    (resetLevelDialogEl ? resetLevelDialogEl.hidden : true) &&
    (timeoutOverlayEl ? timeoutOverlayEl.hidden : true) &&
    (transitionOverlayEl ? transitionOverlayEl.hidden : true);
  const game = initGame(canvas, {
    adventure: launch.adventure,
    levelId: launch.levelId,
    progression: bootstrapMainProgression,
    secretProgression: bootstrapSecretProgression,
    canPause: isOverlayClosed,
    canInteract: isOverlayClosed,
  });
  const unsubscribeUi = bindInputUiFeedback(game.input);
  const unsubscribeHud = bindGravityHudFeedback(game);
  const signalEl = document.getElementById('hud-input-signal');
  const unsubscribeCollision = game.onHazardCollision(() => {
    if (signalEl) {
      signalEl.textContent = 'Mainspring Hit · Reset';
    }
  });
  const restartBtn = document.getElementById('btn-restart');
  const resetGameBtn = document.getElementById('btn-reset-game');
  const nextLevelBtn = document.getElementById('btn-next-level');
  const mainMenuBtn = document.getElementById('btn-main-menu');
  const victoryMenuBtn = document.getElementById('btn-victory-menu');
  const startGameBtn = document.getElementById('btn-start-game');
  const playGameBtn = document.getElementById('btn-play-game');
  const howToPlayBtn = document.getElementById('btn-how-to-play');
  const howToPlayBackBtn = document.getElementById('btn-how-to-play-back');
  const backToStartBtn = document.getElementById('btn-back-to-start');
  const mainMenuNoticeEl = document.getElementById('main-menu-notice');
  const confirmResetBtn = document.getElementById('btn-confirm-reset');
  const cancelResetBtn = document.getElementById('btn-cancel-reset');
  const rotateCcwBtn = document.getElementById('btn-rotate-ccw');
  const rotateCwBtn = document.getElementById('btn-rotate-cw');
  const cycleMirrorBtn = document.getElementById('btn-cycle-mirror');
  const pauseBtn = document.getElementById('btn-pause');
  const audioMuteBtn = document.getElementById('btn-audio-mute');
  const startAudioMuteBtn = document.getElementById('btn-start-audio-mute');
  const settingsMuteBtn = document.getElementById('btn-settings-mute');
  const musicVolumeEl = document.getElementById('audio-music-volume');
  const sfxVolumeEl = document.getElementById('audio-sfx-volume');
  const musicValueEl = document.getElementById('settings-music-value');
  const sfxValueEl = document.getElementById('settings-sfx-value');
  const openSettingsBtn = document.getElementById('btn-open-settings');
  const closeSettingsBtn = document.getElementById('btn-settings-close');
  const toggleTelemetryBtn = document.getElementById('btn-toggle-telemetry');
  const closeTelemetryBtn = document.getElementById('btn-close-telemetry');
  const openAchievementsBtn = document.getElementById('btn-open-achievements');
  const backFromAchievementsBtn = document.getElementById('btn-achievements-back');
  const achievementsListEl = document.getElementById('achievements-list');
  const achievementsSummaryEl = document.getElementById('achievements-summary');
  const achievementToastEl = document.getElementById('achievement-toast');
  const achievementToastBadgeEl = document.getElementById('achievement-toast-badge');
  const achievementToastTitleEl = document.getElementById('achievement-toast-title');
  const achievementToastDescEl = document.getElementById('achievement-toast-desc');
  const audio = createAudioManager();
  const achievements = createAchievementManager();
  const startNav = bindStartPageNavigation({
    startingPageOverlayEl,
    startingPageHomeEl,
    howToPlayPanelEl,
    mainMenuOverlayEl,
    playGameBtn,
    howToPlayBtn,
    howToPlayBackBtn,
    backToStartBtn,
    startGameBtn,
  });
  const { openStartingPage, openMainMenu, closeMainMenu, hideHowToPlay, destroy: destroyStartNav } =
    startNav;
  const achievementsController = bindAchievementsController({
    game,
    achievements,
    achievementsOverlayEl,
    mainMenuOverlayEl,
    openAchievementsBtn,
    backFromAchievementsBtn,
    listEl: achievementsListEl,
    summaryEl: achievementsSummaryEl,
    toastEl: achievementToastEl,
    toastBadgeEl: achievementToastBadgeEl,
    toastTitleEl: achievementToastTitleEl,
    toastDescEl: achievementToastDescEl,
    isActiveGameplay: () => isOverlayClosed() && game.state.status === 'playing',
  });
  const audioController = bindAudioController({
    game,
    audio,
    target: window,
    doc: document,
    isMenuActive: () =>
      (startingPageOverlayEl ? !startingPageOverlayEl.hidden : false) ||
      (mainMenuOverlayEl ? !mainMenuOverlayEl.hidden : false) ||
      (achievementsOverlayEl ? !achievementsOverlayEl.hidden : false),
    muteButtons: [audioMuteBtn, startAudioMuteBtn, settingsMuteBtn],
    musicVolumeEl,
    sfxVolumeEl,
    musicValueEl,
    sfxValueEl,
  });
  const floatingPanels = bindFloatingPanelsController({
    settingsOverlayEl,
    openSettingsBtn,
    closeSettingsBtn,
    telemetryPanelEl,
    toggleTelemetryBtn,
    closeTelemetryBtn,
  });
  const transitionController = bindLevelTransitionController({
    game,
    transitionOverlayEl,
    eyebrowEl: transitionEyebrowEl,
    levelNumEl: transitionLevelNumEl,
    levelNameEl: transitionLevelNameEl,
    levelDifficultyEl: transitionLevelDifficultyEl,
    progressBarEl: transitionProgressBarEl,
    completionControlsEl,
    nextLevelBtn,
    restartBtn,
    resetGameBtn,
    pauseBtn,
    mainMenuBtn,
    telemetryBtn: toggleTelemetryBtn,
    settingsBtn: openSettingsBtn,
    onStateSync: () => audioController.syncAudioMode(),
  });
  const timeChallengeController = bindTimeChallengeController({
    game,
    timeoutOverlayEl,
    timeoutSubtitleEl,
    retryBtn: timeoutRetryBtn,
    mainMenuBtn: timeoutMenuBtn,
    onOpenMainMenu: () => openMainMenu(),
    onStateSync: () => audioController.syncAudioMode(),
  });
  const resetLevelConfirmController = bindResetLevelConfirmController({
    game,
    resetLevelBtn: restartBtn,
    dialogEl: resetLevelDialogEl,
    bodyEl: resetLevelBodyEl,
    confirmBtn: confirmResetLevelBtn,
    cancelBtn: cancelResetLevelBtn,
    isBlocked: () => transitionController.isTransitioning(),
    onResetComplete: () => {
      if (signalEl) {
        signalEl.textContent = 'Standby';
      }
    },
  });
  const resetGameConfirmController = bindResetGameController({
    game,
    resetGameBtn,
    dialogEl: resetDialogEl,
    titleEl: resetDialogTitleEl,
    bodyEl: resetDialogBodyEl,
    optionsStepEl: resetStepOptionsEl,
    confirmStepEl: resetStepConfirmEl,
    summaryEl: resetConfirmSummaryEl,
    choiceMainBtn: resetChoiceMainBtn,
    choiceMainDescEl: resetChoiceMainDescEl,
    choiceSecretBtn: resetChoiceSecretBtn,
    choiceSecretDescEl: resetChoiceSecretDescEl,
    choiceBothBtn: resetChoiceBothBtn,
    choiceBothDescEl: resetChoiceBothDescEl,
    cancelBtn: cancelResetBtn,
    backBtn: resetStep2BackBtn,
    confirmBtn: confirmResetBtn,
    isBlocked: () => transitionController.isTransitioning(),
    onBeforeOpen: () => {
      resetLevelConfirmController.closeDialog();
    },
    onBeforeReset: () => {
      transitionController.cancel();
      resetLevelConfirmController.closeDialog();
      timeChallengeController.closeTimeoutOverlay();
    },
    onResetComplete: () => {
      if (signalEl) {
        signalEl.textContent = 'Standby';
      }
      timeChallengeController.syncTimeoutOverlay();
      audioController.syncAudioMode();
    },
  });
  const levelBtnHandlers = [...document.querySelectorAll('.hud-level-switch .hud-level-btn[data-level]')].map(
    (btn) => {
      const levelId = Number(btn.dataset.level);
      const handler = () => {
        if (transitionController.isTransitioning()) {
          return;
        }
        if (game.progression.isLevelUnlocked(levelId)) {
          game.loadLevel(levelId);
        }
      };
      btn.addEventListener('click', handler);
      return [btn, handler];
    }
  );
  const menuCardHandlers = [...document.querySelectorAll('.main-menu-levels .menu-level-card[data-menu-level]')].map(
    (card) => {
      const levelId = Number(card.dataset.menuLevel);
      const handler = () => {
        if (transitionController.isTransitioning()) {
          return;
        }
        if (game.progression.isLevelUnlocked(levelId)) {
          game.loadLevel(levelId);
          closeMainMenu();
        } else if (mainMenuNoticeEl) {
          mainMenuNoticeEl.textContent = 'Complete the previous chamber to unlock this mechanism.';
        }
      };
      card.addEventListener('click', handler);
      return [card, handler];
    }
  );
  const closeResetDialog = () => {
    resetGameConfirmController.closeDialog();
  };
  const onStartGameClick = () => {
    const highest = game.progression.getHighestUnlockedLevel();
    if (
      (game.getActiveLevel()?.id !== highest || game.state.status === 'timeout') &&
      game.progression.isLevelUnlocked(highest)
    ) {
      game.loadLevel(highest);
    }
    closeMainMenu();
  };
  const onMainMenuClick = () => {
    if (transitionController.isTransitioning()) {
      return;
    }
    timeChallengeController.closeTimeoutOverlay();
    resetLevelConfirmController.closeDialog();
    closeResetDialog();
    floatingPanels.closeSettings();
    floatingPanels.setTelemetryOpen(false);
    achievementsController.closeAchievements({ returnToMenu: false });
    openMainMenu();
  };
  const onMenuBackdropClick = (event) => {
    if (event.target === mainMenuOverlayEl) {
      closeMainMenu();
      timeChallengeController.syncTimeoutOverlay();
      audioController.syncAudioMode();
    }
  };
  const onNextLevelClick = () => {
    if (transitionController.isTransitioning()) {
      return;
    }
    closeResetDialog();
    transitionController.startCompletionTransition();
  };
  const onDialogKeyDown = (event) => {
    if (
      event.key === 'Escape' &&
      (transitionController.isTransitioning() ||
        (transitionOverlayEl && !transitionOverlayEl.hidden))
    ) {
      event.stopPropagation?.();
      return;
    }
    if (event.key === 'Escape' && timeoutOverlayEl && !timeoutOverlayEl.hidden) {
      event.stopPropagation?.();
      return;
    }
    if (event.key === 'Escape' && resetLevelDialogEl && !resetLevelDialogEl.hidden) {
      event.stopPropagation?.();
      resetLevelConfirmController.closeDialog();
      return;
    }
    if (event.key === 'Escape' && resetDialogEl && !resetDialogEl.hidden) {
      event.stopPropagation?.();
      resetGameConfirmController.cancelDialog();
      return;
    }
    if (event.key === 'Escape' && startingPageOverlayEl && !startingPageOverlayEl.hidden) {
      event.stopPropagation?.();
      if (howToPlayPanelEl && !howToPlayPanelEl.hidden) {
        hideHowToPlay();
      }
      return;
    }
    if (event.key === 'Escape' && achievementsOverlayEl && !achievementsOverlayEl.hidden) {
      event.stopPropagation?.();
      achievementsController.closeAchievements({ returnToMenu: true });
      return;
    }
    if (event.key === 'Escape' && settingsOverlayEl && !settingsOverlayEl.hidden) {
      event.stopPropagation?.();
      floatingPanels.closeSettings();
      return;
    }
    if (event.key === 'Escape' && telemetryPanelEl && !telemetryPanelEl.hidden) {
      event.stopPropagation?.();
      floatingPanels.setTelemetryOpen(false);
      return;
    }
    if (event.key === 'Escape' && mainMenuOverlayEl && !mainMenuOverlayEl.hidden) {
      event.stopPropagation?.();
      closeMainMenu();
      timeChallengeController.syncTimeoutOverlay();
      audioController.syncAudioMode();
    }
  };
  const onRotateCcwClick = () => {
    if (isOverlayClosed()) {
      game.rotateSelectedReflector(-1);
    }
  };
  const onRotateCwClick = () => {
    if (isOverlayClosed()) {
      game.rotateSelectedReflector(1);
    }
  };
  const onCycleMirrorClick = () => {
    if (isOverlayClosed()) {
      game.cycleSelectedReflector();
    }
  };
  const onPauseBtnClick = () => {
    if (transitionController.isTransitioning()) {
      return;
    }
    game.togglePause();
  };
  if (launch.openMenuFallback) {
    if (mainMenuOverlayEl) {
      openMainMenu();
    } else if (startingPageOverlayEl) {
      openStartingPage();
    }
    if (mainMenuNoticeEl && launch.accessDenied) {
      mainMenuNoticeEl.textContent =
        game.getUnlockNotice?.() || 'Complete all 5 Main Adventure levels to unlock Secret Chambers.';
    }
    audioController.syncAudioMode();
  } else if (!launch.hasExplicitLevelParam) {
    if (startingPageOverlayEl) {
      openStartingPage();
    } else if (mainMenuOverlayEl) {
      openMainMenu();
    }
    audioController.syncAudioMode();
  }
  nextLevelBtn?.addEventListener('click', onNextLevelClick);
  mainMenuBtn?.addEventListener('click', onMainMenuClick);
  victoryMenuBtn?.addEventListener('click', onMainMenuClick);
  startGameBtn?.addEventListener('click', onStartGameClick);
  rotateCcwBtn?.addEventListener('click', onRotateCcwClick);
  rotateCwBtn?.addEventListener('click', onRotateCwClick);
  cycleMirrorBtn?.addEventListener('click', onCycleMirrorClick);
  pauseBtn?.addEventListener('click', onPauseBtnClick);
  mainMenuOverlayEl?.addEventListener('click', onMenuBackdropClick);
  document.addEventListener('keydown', onDialogKeyDown);

  game.start();

  const cleanup = () => {
    nextLevelBtn?.removeEventListener('click', onNextLevelClick);
    mainMenuBtn?.removeEventListener('click', onMainMenuClick);
    victoryMenuBtn?.removeEventListener('click', onMainMenuClick);
    startGameBtn?.removeEventListener('click', onStartGameClick);
    rotateCcwBtn?.removeEventListener('click', onRotateCcwClick);
    rotateCwBtn?.removeEventListener('click', onRotateCwClick);
    cycleMirrorBtn?.removeEventListener('click', onCycleMirrorClick);
    pauseBtn?.removeEventListener('click', onPauseBtnClick);
    mainMenuOverlayEl?.removeEventListener('click', onMenuBackdropClick);
    document.removeEventListener('keydown', onDialogKeyDown);
    floatingPanels.destroy();
    transitionController.destroy();
    timeChallengeController.destroy();
    resetGameConfirmController.destroy();
    resetLevelConfirmController.destroy();
    audioController.destroy();
    achievementsController.destroy();
    destroyStartNav();
    for (const [card, handler] of menuCardHandlers) {
      card.removeEventListener('click', handler);
    }
    for (const [btn, handler] of levelBtnHandlers) {
      btn.removeEventListener('click', handler);
    }
    unsubscribeCollision();
    unsubscribeUi();
    unsubscribeHud();
    game.destroy();
  };

  window.addEventListener('pagehide', cleanup, { once: true });
  window.__HOROLOGY_GAME__ = game;
  window.__HOROLOGY_AUDIO__ = audio;
  window.__HOROLOGY_ACHIEVEMENTS__ = achievements;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapBrowserGame);
  } else {
    bootstrapBrowserGame();
  }
}
