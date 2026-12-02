import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './src/config.js';
import {
  getGravityState,
  registerSuccessfulAction,
  resetGravityState,
  stepGravityMovement,
} from './src/gravity.js';
import {
  checkMainspringCollisions,
  updateMainspringHazards,
} from './src/hazards/mainspring.js';
import { createInputManager } from './src/input.js';
import { createLevelManager } from './src/levels/index.js';
import { findReflectorAtPoint, rotateReflector } from './src/reflectors.js';
import { createScene, renderEnvironment } from './src/renderer.js';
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
  const levelManager = createLevelManager();
  const initialLevelId = options.levelId ?? 1;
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

  function notifyLevelComplete() {
    const payload = {
      level: levelManager.getActiveLevel(),
      state,
      gravity: getGravityState(state),
      trace: lastTrace,
    };
    for (const listener of [...completionListeners]) {
      listener(payload);
    }
  }

  function isLevelSolved(trace) {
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

  function update(dtSeconds) {
    if (
      state.status !== 'playing' ||
      isHandlingCollision ||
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
      stepGravityMovement(activeLevel.gravityBody, state, dtSeconds, {
        acceleration: 260,
        maxSpeed: 280,
        bounds: {
          cx: scene.cx,
          cy: scene.cy,
          radius: scene.innerRadius - 6,
        },
      });
    }

    const collision = evaluateCollisions();
    if (collision.collided) {
      handleHazardCollisionReset(collision);
    }
  }

  function renderFrame(timeSeconds, nowMs) {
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
      completionFeedback
    );
  }

  function render(timeSeconds = 0) {
    const nowMs = now();
    evaluateCollisions();
    lastTrace = renderFrame(timeSeconds, nowMs);

    if (state.status === 'playing' && !hasCompleted && isLevelSolved(lastTrace)) {
      hasCompleted = true;
      state.status = 'completed';
      completedAtMs = nowMs;
      selectedReflectorId = null;
      lastTrace = renderFrame(timeSeconds, nowMs);
      notifyLevelComplete();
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
    return applyLevelReset(levelManager.loadLevel(levelId));
  }

  function resetLevel(resetOptions = {}) {
    return applyLevelReset(levelManager.resetActiveLevel(), resetOptions);
  }

  const inputUnsubscribers = [];
  if (input) {
    inputUnsubscribers.push(
      input.on('reflector:select', ({ x, y }) => {
        selectReflectorAt(x, y);
      }),
      input.on('reflector:rotate', ({ direction }) => {
        rotateSelectedReflector(direction);
      }),
      input.on('move', ({ axis, direction }) => {
        if (axis === 'x') {
          rotateSelectedReflector(direction);
        }
      }),
      input.on('interact', (payload) => {
        if (payload?.source !== 'mouse') {
          cycleSelectedReflector();
        }
      }),
      input.on('pause', () => {
        if (state.status === 'completed') {
          return;
        }
        state.status = state.status === 'playing' ? 'paused' : 'playing';
        notifyStateChange();
      }),
      input.on('restart', () => {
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
    getActiveLevel: () => levelManager.getActiveLevel(),
    getSelectedReflector,
    getSelectedReflectorId: () => selectedReflectorId,
    getHazardCollision: () => evaluateCollisions(),
    selectReflectorAt,
    rotateSelectedReflector,
    loadLevel,
    resetLevel,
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
  const receiverSlots = [...document.querySelectorAll('.hud-reserved-slots .receiver-slot')];
  const levelBtns = [
    document.getElementById('btn-level-1'),
    document.getElementById('btn-level-2'),
  ];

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
      statusEl.textContent = state.status;
      statusEl.classList.toggle('is-completed', state.status === 'completed');
    }
    if (selectedEl) {
      const selected = game.getSelectedReflector();
      selectedEl.textContent = selected ? `Mirror ${selected.label ?? selected.id}` : 'None';
    }
    for (const btn of levelBtns) {
      if (btn) {
        const btnLevel = Number(btn.dataset.level);
        btn.classList.toggle('is-active', btnLevel === activeLevel?.id);
      }
    }

    const trace = game.getLastTrace?.();
    if (trace && receiverSlots.length > 0) {
      const hitCount = trace.illuminatedReceiverIds.length;
      receiverSlots.forEach((slot, idx) => {
        slot.classList.toggle('is-illuminated', idx < hitCount);
      });
    }
  };

  syncHud(game.state, game.getGravityState(), game.getActiveLevel());
  return game.onStateChange(syncHud);
}

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const requestedLevel = Number(params.get('level')) === 2 ? 2 : 1;

  const game = initGame(canvas, { levelId: requestedLevel });
  const unsubscribeUi = bindInputUiFeedback(game.input);
  const unsubscribeHud = bindGravityHudFeedback(game);
  const signalEl = document.getElementById('hud-input-signal');
  const unsubscribeCollision = game.onHazardCollision(() => {
    if (signalEl) {
      signalEl.textContent = 'Mainspring Hit · Reset';
    }
  });
  const restartBtn = document.getElementById('btn-restart');
  const lvl1Btn = document.getElementById('btn-level-1');
  const lvl2Btn = document.getElementById('btn-level-2');
  const onRestartClick = () => game.resetLevel();
  const onLvl1Click = () => game.loadLevel(1);
  const onLvl2Click = () => game.loadLevel(2);
  restartBtn?.addEventListener('click', onRestartClick);
  lvl1Btn?.addEventListener('click', onLvl1Click);
  lvl2Btn?.addEventListener('click', onLvl2Click);

  game.start();

  const cleanup = () => {
    restartBtn?.removeEventListener('click', onRestartClick);
    lvl1Btn?.removeEventListener('click', onLvl1Click);
    lvl2Btn?.removeEventListener('click', onLvl2Click);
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
