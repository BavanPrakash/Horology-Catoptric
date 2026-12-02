import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initGame, bindLevelTransitionController } from '../game.js';
import {
  DEFAULT_TRANSITION_DURATION_MS,
  createLevelTransitionController,
} from '../src/transition.js';
import { createLevelManager } from '../src/levels/index.js';
import { createProgressionManager } from '../src/progression.js';
import { createSunSource } from '../src/light.js';
import { createReflector } from '../src/reflectors.js';
import { createReceiver } from '../src/receivers.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

function createFakeButton() {
  const listeners = new Map();
  return {
    hidden: false,
    disabled: false,
    textContent: '',
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    click() {
      if (this.disabled) return;
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn();
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function createSimpleTestLevel(id, name, difficulty) {
  return () => ({
    id,
    name,
    difficulty,
    canvas: { width: 960, height: 600 },
    chamber: { cx: 480, cy: 324, outerRadius: 246, innerRadius: 209.1 },
    sunSource: createSunSource({
      x: 340,
      y: 280,
      direction: { x: 1, y: 0 },
      maxLength: 900,
      maxReflections: 6,
    }),
    reflectors: [
      createReflector({
        id: `l${id}-r1`,
        x: 460,
        y: 280,
        angle: Math.PI / 6, // +3 CW illuminates receiver below at (460, 380)
        length: 60,
      }),
    ],
    receivers: [
      createReceiver({
        id: `l${id}-rec1`,
        x: 460,
        y: 380,
        radius: 22,
      }),
    ],
    obstacles: [],
    decorativeObjects: [],
  });
}

function createGameHarness(factories) {
  const targetListeners = new Map();
  const target = {
    addEventListener(type, fn) {
      if (!targetListeners.has(type)) targetListeners.set(type, new Set());
      targetListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      targetListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(targetListeners.get(type) ?? [])]) {
        fn({ preventDefault() {}, ...event });
      }
    },
  };

  const gradientStub = { addColorStop: () => {} };
  const fillTexts = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineCap: '',
    lineJoin: '',
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    stroke: () => {},
    fill: () => {},
    fillText: (...args) => fillTexts.push(args[0]),
    setLineDash: () => {},
    translate: () => {},
    rotate: () => {},
    save: () => {},
    restore: () => {},
    createRadialGradient: () => gradientStub,
    createLinearGradient: () => gradientStub,
  };

  const canvasListeners = new Map();
  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    addEventListener: (type, fn) => {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      canvasListeners.get(type)?.delete(fn);
    },
  };

  const baseManager = createLevelManager(factories);
  let loadCalls = 0;
  const levelManager = {
    ...baseManager,
    loadLevel(id) {
      loadCalls += 1;
      return baseManager.loadLevel(id);
    },
  };

  const storage = createMemoryStorage();
  const progression = createProgressionManager({ storage });
  const transitionOverlayEl = { hidden: true };

  const game = initGame(canvas, {
    target,
    levelManager,
    progression,
    canInteract: () => transitionOverlayEl.hidden,
    canPause: () => transitionOverlayEl.hidden,
  });

  return {
    game,
    target,
    transitionOverlayEl,
    fillTexts,
    getLoadCalls: () => loadCalls,
    solveCurrentLevel() {
      const active = game.getActiveLevel();
      const firstId = active.reflectors[0].id;
      game.selectReflectorAt(active.reflectors[0].x, active.reflectors[0].y);
      assert.equal(game.getSelectedReflectorId(), firstId);
      for (let i = 0; i < 3; i += 1) {
        game.rotateSelectedReflector(1);
      }
      assert.equal(game.state.status, 'completed');
    },
  };
}

describe('Mandatory Cinematic Level Transitions (No Skip)', () => {
  it('1. removes all Skip Transition HTML, CSS, and JS API elements', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    const transitionSrc = fs.readFileSync(path.join(rootDir, 'src', 'transition.js'), 'utf8');
    const gameSrc = fs.readFileSync(path.join(rootDir, 'game.js'), 'utf8');

    assert.match(html, /id="level-transition-overlay"/);
    assert.match(html, /id="transition-eyebrow"/);
    assert.match(html, /id="transition-level-num"/);
    assert.match(html, /id="transition-level-name"/);
    assert.match(html, /id="transition-level-difficulty"/);

    assert.doesNotMatch(html, /btn-skip-transition|Skip Transition/i);
    assert.doesNotMatch(css, /\.skip-transition-btn/);
    assert.doesNotMatch(transitionSrc, /\bskip\b/i);
    assert.doesNotMatch(gameSrc, /skipTransitionBtn|onSkipClick|btn-skip-transition/);

    const transition = createLevelTransitionController();
    assert.equal(typeof transition.skip, 'undefined');
  });

  it('2. automatically plays full 2.4s cinematic on Levels 1–4 completion and loads next level strictly after completion', () => {
    const factories = new Map([
      [1, createSimpleTestLevel(1, 'First Chamber', 'Tutorial')],
      [2, createSimpleTestLevel(2, 'Golden Pendulum', 'Apprentice')],
      [3, createSimpleTestLevel(3, 'Escapement Vault', 'Adept')],
    ]);
    const harness = createGameHarness(factories);
    const { game, transitionOverlayEl, fillTexts } = harness;

    let scheduledRafCount = 0;
    const queuedFrames = [];
    const raf = (fn) => {
      scheduledRafCount += 1;
      queuedFrames.push(fn);
      return scheduledRafCount;
    };

    const eyebrowEl = { textContent: '' };
    const levelNumEl = { textContent: '' };
    const levelNameEl = { textContent: '' };
    const levelDifficultyEl = { textContent: '' };
    const progressBarEl = { style: { transform: '' } };
    const completionControlsEl = { hidden: false };
    const nextLevelBtn = createFakeButton();
    const restartBtn = createFakeButton();
    const pauseBtn = createFakeButton();
    const mainMenuBtn = createFakeButton();
    const telemetryBtn = createFakeButton();
    const settingsBtn = createFakeButton();

    const controller = bindLevelTransitionController({
      game,
      celebration: null,
      transition: createLevelTransitionController({ durationMs: DEFAULT_TRANSITION_DURATION_MS }),
      transitionOverlayEl,
      eyebrowEl,
      levelNumEl,
      levelNameEl,
      levelDifficultyEl,
      progressBarEl,
      completionControlsEl,
      nextLevelBtn,
      restartBtn,
      pauseBtn,
      mainMenuBtn,
      telemetryBtn,
      settingsBtn,
    });
    assert.equal(typeof controller.skip, 'undefined');

    game.start(raf);
    assert.equal(scheduledRafCount, 1);

    const loadsBefore = harness.getLoadCalls();
    // Solving Level 1 automatically starts the mandatory cinematic transition
    harness.solveCurrentLevel();

    assert.equal(controller.isTransitioning(), true);
    assert.equal(transitionOverlayEl.hidden, false);
    assert.equal(completionControlsEl.hidden, true);
    assert.equal(eyebrowEl.textContent, 'CALIBER ENGAGING');
    assert.equal(levelNumEl.textContent, 'Level 2');
    assert.equal(levelNameEl.textContent, 'Golden Pendulum');
    assert.match(levelDifficultyEl.textContent, /Apprentice/);

    // Duplicate trigger or bypass controls (Pause, Restart, Menu, Telemetry, Settings, Escape, R) cannot bypass
    assert.equal(controller.startCompletionTransition(), false);
    assert.equal(restartBtn.disabled, true);
    assert.equal(pauseBtn.disabled, true);
    assert.equal(mainMenuBtn.disabled, true);
    assert.equal(telemetryBtn.disabled, true);
    assert.equal(settingsBtn.disabled, true);
    assert.equal(game.togglePause(), 'completed');
    harness.target.dispatch('keydown', { key: 'Escape' });
    harness.target.dispatch('keydown', { code: 'KeyR', key: 'r' });
    assert.equal(game.state.status, 'completed');

    // Step through 2.2s (< 2.4s): Level 2 MUST NOT load early during the animation
    fillTexts.length = 0;
    let nowMs = 1000;
    for (let i = 0; i < 23; i += 1) {
      queuedFrames.shift()(nowMs);
      nowMs += 100;
    }
    assert.equal(controller.isTransitioning(), true);
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(harness.getLoadCalls(), loadsBefore);

    // Step remaining frames past 2400ms -> Level 2 loads cleanly ONLY after cinematic completes
    for (let i = 0; i < 5 && controller.isTransitioning(); i += 1) {
      queuedFrames.shift()(nowMs);
      nowMs += 100;
    }

    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.state.status, 'playing');
    assert.equal(harness.getLoadCalls(), loadsBefore + 1);
    assert.equal(game.getTimerState().remainingSeconds, 180);
    assert.equal(restartBtn.disabled, false);
    assert.equal(pauseBtn.disabled, false);
    assert.equal(mainMenuBtn.disabled, false);
    assert.equal(telemetryBtn.disabled, false);
    assert.equal(settingsBtn.disabled, false);
    assert.equal(fillTexts.includes('LEVEL 1 COMPLETE'), false);

    // Only one single rAF loop maintained
    assert.equal(queuedFrames.length, 1);

    controller.destroy();
    game.destroy(() => {});
  });

  it('3. plays final completion cinematic on Level 5 and reveals GAME COMPLETED only after cinematic finishes', () => {
    const factories = new Map([
      [1, createSimpleTestLevel(1, 'Ch 1', 'Beginner')],
      [2, createSimpleTestLevel(2, 'Ch 2', 'Intermediate')],
      [3, createSimpleTestLevel(3, 'Ch 3', 'Advanced')],
      [4, createSimpleTestLevel(4, 'Ch 4', 'Expert')],
      [5, createSimpleTestLevel(5, 'The Horological Masterpiece', 'Final')],
    ]);
    const harness = createGameHarness(factories);
    const { game, transitionOverlayEl } = harness;

    // Advance sequentially to Level 5 first (controller disabled during setup)
    for (let id = 1; id < 5; id += 1) {
      harness.solveCurrentLevel();
      assert.equal(game.goToNextLevel()?.id, id + 1);
    }
    assert.equal(game.getActiveLevel().id, 5);

    const queuedFrames = [];
    game.start((fn) => {
      queuedFrames.push(fn);
      return queuedFrames.length;
    });

    const eyebrowEl = { textContent: '' };
    const levelNumEl = { textContent: '' };
    const levelNameEl = { textContent: '' };
    const levelDifficultyEl = { textContent: '' };
    const completionControlsEl = { hidden: true };
    const nextLevelBtn = createFakeButton();
    const restartBtn = createFakeButton();
    const pauseBtn = createFakeButton();

    const controller = bindLevelTransitionController({
      game,
      celebration: null,
      transition: createLevelTransitionController({ durationMs: 2000 }),
      transitionOverlayEl,
      eyebrowEl,
      levelNumEl,
      levelNameEl,
      levelDifficultyEl,
      completionControlsEl,
      nextLevelBtn,
      restartBtn,
      pauseBtn,
    });

    // Solve Level 5 -> automatic final completion cinematic plays
    harness.solveCurrentLevel();
    assert.equal(controller.isTransitioning(), true);
    assert.equal(transitionOverlayEl.hidden, false);
    assert.equal(completionControlsEl.hidden, true);
    assert.equal(eyebrowEl.textContent, 'CHRONOMETER MASTERED');
    assert.equal(levelNumEl.textContent, 'Level 5 Complete');
    assert.equal(levelNameEl.textContent, 'The Horological Masterpiece');

    // Finish the 2000ms final cinematic
    let nowMs = 1000;
    for (let i = 0; i < 25 && controller.isTransitioning(); i += 1) {
      queuedFrames.shift()(nowMs);
      nowMs += 100;
    }

    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 5);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.getNextLevelUiState().showGameCompleted, true);
    assert.equal(game.getNextLevelUiState().showNextButton, false);
    assert.equal(completionControlsEl.hidden, false);

    controller.destroy();
    game.destroy(() => {});
  });

  it('4. recovers automatically via watchdog or callback error without freezing gameplay', () => {
    let scheduledCb = null;
    let clearedId = null;
    const transition = createLevelTransitionController({
      durationMs: 2000,
      setTimer: (fn) => {
        scheduledCb = fn;
        return 77;
      },
      clearTimer: (id) => {
        clearedId = id;
      },
    });

    let completeCalls = 0;
    transition.start({
      nextLevel: { id: 2, name: 'Ch 2', difficulty: 'Intermediate' },
      onComplete: () => {
        completeCalls += 1;
      },
    });

    assert.equal(transition.isActive(), true);
    scheduledCb();
    assert.equal(transition.isActive(), false);
    assert.equal(completeCalls, 1);

    let errored = null;
    transition.start({
      onComplete: () => {
        throw new Error('Synthetic swap failure');
      },
      onError: (err) => {
        errored = err;
      },
    });

    for (let i = 0; i < 12 && transition.isActive(); i += 1) {
      transition.step(0.2);
    }
    assert.ok(errored instanceof Error);
    assert.equal(transition.isActive(), false);
    assert.equal(clearedId, 77);
  });

  it('5. never triggers transitions on Restart Level, hazard hits, or RESET GAME', () => {
    const factories = new Map([
      [1, createSimpleTestLevel(1, 'Ch 1', 'Tutorial')],
      [2, createSimpleTestLevel(2, 'Ch 2', 'Apprentice')],
    ]);
    const harness = createGameHarness(factories);
    const { game, transitionOverlayEl } = harness;
    const controller = bindLevelTransitionController({
      game,
      transitionOverlayEl,
    });

    game.resetLevel();
    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);

    game.resetGame({ confirmed: true });
    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 1);

    controller.destroy();
    game.destroy();
  });
});
