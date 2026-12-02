import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './src/config.js';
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
  findEscapementAtPoint,
  resetEscapements,
  toggleEscapement,
} from './src/mechanisms/escapement.js';
import {
  evaluateMasterMechanism,
  resetMasterMechanism,
} from './src/mechanisms/master-mechanism.js';
import { TOTAL_LEVELS, createProgressionManager } from './src/progression.js';
import { findReflectorAtPoint, rotateReflector } from './src/reflectors.js';
import { computeOpticalTrace, createScene, renderEnvironment } from './src/renderer.js';
import { createInitialState } from './src/state.js';

export { createInitialState };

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
  const progression =
    options.progression ?? createProgressionManager({ storage: options.storage });

  const requestedLevelId = options.levelId ?? 1;
  const isSupportedRequest = levelManager.getSupportedLevelIds().includes(requestedLevelId);
  let unlockNotice = '';
  let initialLevelId = 1;
  if (isSupportedRequest && progression.isLevelUnlocked(requestedLevelId)) {
    initialLevelId = requestedLevelId;
  } else if (requestedLevelId !== 1) {
    unlockNotice = isSupportedRequest
      ? 'Complete the previous level to unlock this level.'
      : `Requested level ${requestedLevelId} does not exist.`;
  }

  levelManager.loadLevel(initialLevelId);
  state.currentLevel = initialLevelId;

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
  let selectedReflectorId = null;
  let lastHazardCollision = { collided: false, touching: false, hits: [], firstHit: null };
  const stateListeners = new Set();
  const completionListeners = new Set();
  const collisionListeners = new Set();

  function getActiveReflectors() {
    if (state.reflectors?.length) {
      return state.reflectors;
    }
    return levelManager.getActiveLevel()?.reflectors ?? [];
  }

  function getActiveReceivers() {
    if (state.receivers?.length) {
      return state.receivers;
    }
    return levelManager.getActiveLevel()?.receivers ?? [];
  }

  function getActiveHazards() {
    if (state.hazards?.length) {
      return state.hazards;
    }
    return levelManager.getActiveLevel()?.hazards ?? [];
  }

  function getActiveEscapements() {
    if (state.escapements?.length) {
      return state.escapements;
    }
    return levelManager.getActiveLevel()?.escapements ?? [];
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
      listener(state, gravity, levelManager.getActiveLevel());
    }
  }

  function notifyLevelComplete(progressionResult = null) {
    const payload = {
      level: levelManager.getActiveLevel(),
      state,
      gravity: getGravityState(state),
      trace: lastTrace,
      progression: progression.getSnapshot(),
      progressionResult,
      unlockNotice,
    };
    for (const listener of [...completionListeners]) {
      listener(payload);
    }
  }

  function isLevelSolved(trace) {
    const activeLevel = levelManager.getActiveLevel();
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
      levelId: levelManager.getActiveLevel()?.id ?? state.currentLevel,
      collision,
    };
    for (const listener of [...collisionListeners]) {
      listener(payload);
    }
  }

  function evaluateCollisions() {
    const activeLevel = levelManager.getActiveLevel();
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
      resetLevel({ preserveCollisionFlash: true });
      notifyHazardCollision(collision);
      return true;
    } finally {
      isHandlingCollision = false;
    }
  }

  function isInteractionAllowed() {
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

    const activeLevel = levelManager.getActiveLevel();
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
      levelManager.getActiveLevel(),
      completionFeedback,
      precomputedOptical
    );
  }

  function render(timeSeconds = 0) {
    const nowMs = now();
    const activeLevel = levelManager.getActiveLevel();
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
    if (state.status === 'playing' && !hasCompleted && isLevelSolved(lastTrace)) {
      hasCompleted = true;
      state.status = 'completed';
      completedAtMs = nowMs;
      selectedReflectorId = null;

      const activeId = levelManager.getActiveLevel()?.id ?? state.currentLevel;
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
      }
    }

    lastTrace = renderFrame(timeSeconds, nowMs, optical);

    if (completionResult) {
      notifyLevelComplete(completionResult);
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

    return {
      ...actionResult,
      reflectorId: reflector.id,
      angle: rotResult.angle,
    };
  }

  function applyLevelReset(levelConfig, resetOptions = {}) {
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
    render(0);
    notifyStateChange();
    return levelConfig;
  }

  function loadLevel(levelId = 1) {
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
    unlockNotice = '';
    return applyLevelReset(levelManager.loadLevel(levelId));
  }

  function resetLevel(resetOptions = {}) {
    if (!resetOptions.preserveCollisionFlash) {
      unlockNotice = '';
    }
    return applyLevelReset(levelManager.resetActiveLevel(), resetOptions);
  }

  function resetGame(resetOptions = {}) {
    if (!resetOptions.confirmed) {
      return { reset: false, cancelled: true };
    }

    progression.resetProgress();
    unlockNotice = '';
    applyLevelReset(levelManager.loadLevel(1));
    return { reset: true, cancelled: false };
  }

  function requestResetGame(confirmFn = options.confirmReset) {
    const approved = typeof confirmFn === 'function' ? Boolean(confirmFn()) : false;
    if (!approved) {
      return { reset: false, cancelled: true };
    }
    return resetGame({ confirmed: true });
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

    const currentId = levelManager.getActiveLevel()?.id ?? state.currentLevel;
    if (currentId >= TOTAL_LEVELS) {
      return {
        visible: true,
        showNextButton: false,
        showGameCompleted: true,
        nextLevel: null,
        buttonText: 'NEXT LEVEL',
        nextLabel: '',
        gameCompletedText: 'GAME COMPLETED',
      };
    }

    const nextId = currentId + 1;
    return {
      visible: true,
      showNextButton: true,
      showGameCompleted: false,
      nextLevel: nextId,
      buttonText: 'NEXT LEVEL',
      nextLabel: `Next: Level ${nextId}`,
      gameCompletedText: '',
    };
  }

  function goToNextLevel() {
    if (isTransitioningLevel || state.status !== 'completed') {
      return null;
    }

    const currentId = levelManager.getActiveLevel()?.id ?? state.currentLevel;
    if (currentId >= TOTAL_LEVELS) {
      return null;
    }

    const nextId = currentId + 1;
    if (!progression.isLevelUnlocked(nextId)) {
      unlockNotice = 'Complete the previous level to unlock this level.';
      notifyStateChange();
      return null;
    }

    isTransitioningLevel = true;
    try {
      return loadLevel(nextId);
    } finally {
      isTransitioningLevel = false;
    }
  }

  function togglePause() {
    if (state.status === 'completed') {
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
        selectReflectorAt(x, y);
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
          toggleEscapementAt(payload.x, payload.y);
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

      update(dtSeconds);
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
    collisionListeners.clear();
    input?.destroy();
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

  function onHazardCollision(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    collisionListeners.add(listener);
    return () => collisionListeners.delete(listener);
  }

  const initialTrace = render(0);

  return {
    canvas,
    ctx,
    state,
    scene,
    input,
    levelManager,
    progression,
    getActiveLevel: () => levelManager.getActiveLevel(),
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
    resetLevel,
    resetGame,
    requestResetGame,
    getNextLevelUiState,
    goToNextLevel,
    update,
    getLastTrace: () => lastTrace ?? initialTrace,
    getGravityState: () => getGravityState(state),
    performAction,
    onStateChange,
    onLevelComplete,
    onHazardCollision,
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
    if (pauseBtnEl) {
      pauseBtnEl.disabled = state.status === 'completed';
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
    if (completionControlsEl) {
      completionControlsEl.hidden = !nextUi.visible;
    }
    if (nextLevelBtnEl) {
      nextLevelBtnEl.hidden = !nextUi.showNextButton;
      nextLevelBtnEl.disabled = !nextUi.showNextButton;
      nextLevelBtnEl.textContent = nextUi.buttonText;
    }
    if (nextLevelLabelEl) {
      nextLevelLabelEl.hidden = !nextUi.showNextButton;
      nextLevelLabelEl.textContent = nextUi.nextLabel;
    }
    if (gameCompletedBadgeEl) {
      gameCompletedBadgeEl.hidden = !nextUi.showGameCompleted;
      gameCompletedBadgeEl.textContent = nextUi.gameCompletedText;
    }
    if (victoryMenuBtnEl) {
      victoryMenuBtnEl.hidden = !nextUi.showGameCompleted;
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

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const parsedLevel = Number(params.get('level'));
  const requestedLevel = Number.isInteger(parsedLevel) && parsedLevel >= 1 ? parsedLevel : 1;

  const startingPageOverlayEl = document.getElementById('starting-page-overlay');
  const startingPageHomeEl = document.getElementById('starting-page-home');
  const howToPlayPanelEl = document.getElementById('how-to-play-panel');
  const mainMenuOverlayEl = document.getElementById('main-menu-overlay');
  const resetDialogEl = document.getElementById('reset-confirm-dialog');
  const isOverlayClosed = () =>
    (startingPageOverlayEl ? startingPageOverlayEl.hidden : true) &&
    (mainMenuOverlayEl ? mainMenuOverlayEl.hidden : true) &&
    (resetDialogEl ? resetDialogEl.hidden : true);
  const game = initGame(canvas, {
    levelId: requestedLevel,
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
  const levelBtnHandlers = [...document.querySelectorAll('.hud-level-switch .hud-level-btn[data-level]')].map(
    (btn) => {
      const levelId = Number(btn.dataset.level);
      const handler = () => {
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
    if (resetDialogEl) {
      resetDialogEl.hidden = true;
    }
  };
  const onStartGameClick = () => {
    const highest = game.progression.getHighestUnlockedLevel();
    if (game.getActiveLevel()?.id !== highest && game.progression.isLevelUnlocked(highest)) {
      game.loadLevel(highest);
    }
    closeMainMenu();
  };
  const onMainMenuClick = () => {
    closeResetDialog();
    openMainMenu();
  };
  const onMenuBackdropClick = (event) => {
    if (event.target === mainMenuOverlayEl) {
      closeMainMenu();
    }
  };
  const onRestartClick = () => {
    closeResetDialog();
    game.resetLevel();
  };
  const onNextLevelClick = () => {
    closeResetDialog();
    game.goToNextLevel();
  };
  const onResetGameClick = () => {
    if (resetDialogEl) {
      resetDialogEl.hidden = false;
      cancelResetBtn?.focus?.();
      return;
    }
    const result = game.requestResetGame(() =>
      typeof window.confirm === 'function'
        ? window.confirm('Reset all saved level progression and return to Level 1?')
        : false
    );
    if (result.reset && signalEl) {
      signalEl.textContent = 'Standby';
    }
  };
  const onConfirmResetClick = () => {
    closeResetDialog();
    const result = game.requestResetGame(() => true);
    if (result.reset && signalEl) {
      signalEl.textContent = 'Standby';
    }
  };
  const onCancelResetClick = () => {
    closeResetDialog();
    game.requestResetGame(() => false);
  };
  const onResetDialogBackdropClick = (event) => {
    if (event.target === resetDialogEl) {
      onCancelResetClick();
    }
  };
  const onDialogKeyDown = (event) => {
    if (event.key === 'Escape' && resetDialogEl && !resetDialogEl.hidden) {
      event.stopPropagation?.();
      onCancelResetClick();
      return;
    }
    if (event.key === 'Escape' && startingPageOverlayEl && !startingPageOverlayEl.hidden) {
      event.stopPropagation?.();
      if (howToPlayPanelEl && !howToPlayPanelEl.hidden) {
        hideHowToPlay();
      }
      return;
    }
    if (event.key === 'Escape' && mainMenuOverlayEl && !mainMenuOverlayEl.hidden) {
      event.stopPropagation?.();
      closeMainMenu();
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
    game.togglePause();
  };
  if (!params.has('level')) {
    if (startingPageOverlayEl) {
      openStartingPage();
    } else if (mainMenuOverlayEl) {
      openMainMenu();
    }
  }
  restartBtn?.addEventListener('click', onRestartClick);
  resetGameBtn?.addEventListener('click', onResetGameClick);
  nextLevelBtn?.addEventListener('click', onNextLevelClick);
  mainMenuBtn?.addEventListener('click', onMainMenuClick);
  victoryMenuBtn?.addEventListener('click', onMainMenuClick);
  startGameBtn?.addEventListener('click', onStartGameClick);
  rotateCcwBtn?.addEventListener('click', onRotateCcwClick);
  rotateCwBtn?.addEventListener('click', onRotateCwClick);
  cycleMirrorBtn?.addEventListener('click', onCycleMirrorClick);
  pauseBtn?.addEventListener('click', onPauseBtnClick);
  mainMenuOverlayEl?.addEventListener('click', onMenuBackdropClick);
  confirmResetBtn?.addEventListener('click', onConfirmResetClick);
  cancelResetBtn?.addEventListener('click', onCancelResetClick);
  resetDialogEl?.addEventListener('click', onResetDialogBackdropClick);
  document.addEventListener('keydown', onDialogKeyDown);

  game.start();

  const cleanup = () => {
    restartBtn?.removeEventListener('click', onRestartClick);
    resetGameBtn?.removeEventListener('click', onResetGameClick);
    nextLevelBtn?.removeEventListener('click', onNextLevelClick);
    mainMenuBtn?.removeEventListener('click', onMainMenuClick);
    victoryMenuBtn?.removeEventListener('click', onMainMenuClick);
    startGameBtn?.removeEventListener('click', onStartGameClick);
    rotateCcwBtn?.removeEventListener('click', onRotateCcwClick);
    rotateCwBtn?.removeEventListener('click', onRotateCwClick);
    cycleMirrorBtn?.removeEventListener('click', onCycleMirrorClick);
    pauseBtn?.removeEventListener('click', onPauseBtnClick);
    mainMenuOverlayEl?.removeEventListener('click', onMenuBackdropClick);
    confirmResetBtn?.removeEventListener('click', onConfirmResetClick);
    cancelResetBtn?.removeEventListener('click', onCancelResetClick);
    resetDialogEl?.removeEventListener('click', onResetDialogBackdropClick);
    document.removeEventListener('keydown', onDialogKeyDown);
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
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapBrowserGame);
  } else {
    bootstrapBrowserGame();
  }
}
