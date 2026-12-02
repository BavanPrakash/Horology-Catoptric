import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initGame, bindLevelTransitionController } from '../game.js';
import {
  DEFAULT_SWAP_PROGRESS,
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
        angle: Math.PI / 6,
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

describe('Cinematic Level Transitions', () => {
  it('1. verifies HTML overlay elements and responsive CSS transition rules exist', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');

    assert.match(html, /id="level-transition-overlay"/);
    assert.match(html, /id="transition-level-num"/);
    assert.match(html, /id="transition-level-name"/);
    assert.match(html, /id="transition-level-difficulty"/);
    assert.match(html, /id="btn-skip-transition"/);

    assert.match(css, /\.level-transition-overlay\s*\{/);
    assert.match(css, /\.transition-card\s*\{/);
    assert.match(css, /\.skip-transition-btn\s*\{/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  });

  it('2. drives timed 2.4s transition across dim, single midpoint swap, reveal, and gameplay resume', () => {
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

    const levelNumEl = { textContent: '' };
    const levelNameEl = { textContent: '' };
    const levelDifficultyEl = { textContent: '' };
    const progressBarEl = { style: { transform: '' } };
    const skipBtn = createFakeButton();
    const completionControlsEl = { hidden: false };
    const nextLevelBtn = createFakeButton();
    const restartBtn = createFakeButton();
    const pauseBtn = createFakeButton();

    const controller = bindLevelTransitionController({
      game,
      transition: createLevelTransitionController({ durationMs: DEFAULT_TRANSITION_DURATION_MS }),
      transitionOverlayEl,
      levelNumEl,
      levelNameEl,
      levelDifficultyEl,
      progressBarEl,
      skipBtn,
      completionControlsEl,
      nextLevelBtn,
      restartBtn,
      pauseBtn,
    });

    harness.solveCurrentLevel();
    const loadsBefore = harness.getLoadCalls();

    game.start(raf);
    assert.equal(scheduledRafCount, 1);

    const started = controller.startNextLevelTransition();
    assert.equal(started, true);
    assert.equal(controller.isTransitioning(), true);
    assert.equal(transitionOverlayEl.hidden, false);
    assert.equal(completionControlsEl.hidden, true);
    assert.equal(levelNumEl.textContent, 'Level 2');
    assert.equal(levelNameEl.textContent, 'Golden Pendulum');
    assert.match(levelDifficultyEl.textContent, /Apprentice/);
    assert.equal(restartBtn.disabled, true);
    assert.equal(pauseBtn.disabled, true);

    // Input & pause are blocked while transition overlay is open
    assert.equal(game.togglePause(), 'completed');
    harness.target.dispatch('keydown', { key: 'Escape' });
    assert.equal(game.state.status, 'completed');

    // Step smoothly using 100ms chunks up to just before midpoint (1.0s < 1.08s)
    let nowMs = 1000;
    for (let i = 0; i < 11; i += 1) {
      const fn = queuedFrames.shift();
      assert.ok(fn);
      fn(nowMs);
      nowMs += 100; // 100ms per tick -> 1.0s elapsed across 10 steps
    }
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(harness.getLoadCalls(), loadsBefore);

    // Next step crosses swapProgress (0.45 * 2400 = 1080ms) -> swaps cleanly once
    queuedFrames.shift()(nowMs);
    nowMs += 100;
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(harness.getLoadCalls(), loadsBefore + 1);
    assert.equal(controller.isTransitioning(), true);
    assert.equal(transitionOverlayEl.hidden, false);

    // During reveal phase, completion banner should NOT render and gameplay remains blocked until finish
    fillTexts.length = 0;
    queuedFrames.shift()(nowMs);
    nowMs += 100;
    assert.equal(fillTexts.includes('GAME CHAMBER COMPLETE'), false);
    assert.equal(game.togglePause(), 'playing');

    // Advance remainder of 2400ms transition in 100ms increments
    for (let i = 0; i < 14 && controller.isTransitioning(); i += 1) {
      queuedFrames.shift()(nowMs);
      nowMs += 100;
    }

    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(restartBtn.disabled, false);
    assert.equal(pauseBtn.disabled, false);
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(harness.getLoadCalls(), loadsBefore + 1);

    // Only one single rAF loop was ever maintained
    assert.equal(scheduledRafCount > 1, true);
    assert.equal(queuedFrames.length, 1);

    controller.destroy();
    game.destroy(() => {});
  });

  it('3. supports Skip Transition without duplicate level loads and unlocks controls immediately', () => {
    const factories = new Map([
      [1, createSimpleTestLevel(1, 'First Chamber', 'Tutorial')],
      [2, createSimpleTestLevel(2, 'Golden Pendulum', 'Apprentice')],
    ]);
    const harness = createGameHarness(factories);
    const { game, transitionOverlayEl } = harness;
    const skipBtn = createFakeButton();
    const restartBtn = createFakeButton();
    const pauseBtn = createFakeButton();

    const controller = bindLevelTransitionController({
      game,
      transitionOverlayEl,
      skipBtn,
      restartBtn,
      pauseBtn,
    });

    harness.solveCurrentLevel();
    const loadsBefore = harness.getLoadCalls();

    assert.equal(controller.startNextLevelTransition(), true);
    assert.equal(controller.isTransitioning(), true);

    skipBtn.click();

    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(harness.getLoadCalls(), loadsBefore + 1);
    assert.equal(restartBtn.disabled, false);
    assert.equal(pauseBtn.disabled, false);

    // Extra skip click is a safe no-op
    assert.equal(controller.skip(), false);
    assert.equal(harness.getLoadCalls(), loadsBefore + 1);

    controller.destroy();
    assert.equal(skipBtn.listenerCount('click'), 0);
    game.destroy();
  });

  it('4. recovers automatically via watchdog or callback error without freezing the game', () => {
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

    let swapCalls = 0;
    let completeCalls = 0;
    transition.start({
      nextLevel: { id: 2, name: 'Ch 2', difficulty: 'Apprentice' },
      onMidpointSwap: () => {
        swapCalls += 1;
      },
      onComplete: () => {
        completeCalls += 1;
      },
    });

    assert.equal(transition.isActive(), true);
    assert.equal(typeof scheduledCb, 'function');

    // Simulate stalled animation frames triggering watchdog fail-safe
    scheduledCb();
    assert.equal(transition.isActive(), false);
    assert.equal(swapCalls, 1);
    assert.equal(completeCalls, 1);

    // Also recover cleanly if midpoint swap throws an exception
    let errored = null;
    transition.start({
      onMidpointSwap: () => {
        throw new Error('Synthetic swap failure');
      },
      onComplete: () => {
        completeCalls += 1;
      },
      onError: (err) => {
        errored = err;
      },
    });

    for (let i = 0; i < 6; i += 1) {
      transition.step(0.2);
    }
    assert.ok(errored instanceof Error);
    for (let i = 0; i < 6; i += 1) {
      transition.step(0.2);
    }
    assert.equal(transition.isActive(), false);
    assert.equal(completeCalls, 2);
    assert.equal(clearedId, 77);
  });

  it('5. never triggers transitions on Restart Level, RESET GAME, or Level 5 completion', () => {
    const factories = new Map([
      [1, createSimpleTestLevel(1, 'Ch 1', 'Tutorial')],
      [2, createSimpleTestLevel(2, 'Ch 2', 'Apprentice')],
      [3, createSimpleTestLevel(3, 'Ch 3', 'Adept')],
      [4, createSimpleTestLevel(4, 'Ch 4', 'Master')],
      [5, createSimpleTestLevel(5, 'Ch 5', 'Grandmaster')],
    ]);
    const harness = createGameHarness(factories);
    const { game, transitionOverlayEl } = harness;
    const controller = bindLevelTransitionController({
      game,
      transitionOverlayEl,
    });

    // Restart Level never transitions
    game.resetLevel();
    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);

    // RESET GAME cancels active transition and never replays it
    harness.solveCurrentLevel();
    controller.startNextLevelTransition();
    assert.equal(controller.isTransitioning(), true);
    controller.cancel();
    game.resetGame({ confirmed: true });
    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 1);

    // Complete Levels 1..5 sequentially and verify Level 5 has no transition
    for (let id = 1; id < 5; id += 1) {
      harness.solveCurrentLevel();
      assert.equal(controller.startNextLevelTransition(), true);
      assert.equal(controller.skip(), true);
    }
    assert.equal(game.getActiveLevel().id, 5);
    harness.solveCurrentLevel();
    assert.equal(controller.startNextLevelTransition(), false);
    assert.equal(controller.isTransitioning(), false);

    controller.destroy();
    game.destroy();
  });
});
