import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bindLevelTransitionController, initGame } from '../game.js';
import {
  DEFAULT_CELEBRATION_DURATION_MS,
  DEFAULT_FINAL_CELEBRATION_DURATION_MS,
  createCelebrationController,
} from '../src/celebration.js';
import { createLevelTransitionController } from '../src/transition.js';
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

function createSimpleLevel(id, name, difficulty) {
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
        id: `cel-${id}-r1`,
        x: 460,
        y: 280,
        angle: Math.PI / 6,
        length: 60,
      }),
    ],
    receivers: [
      createReceiver({
        id: `cel-${id}-rec1`,
        x: 460,
        y: 380,
        radius: 22,
      }),
    ],
    obstacles: [],
    decorativeObjects: [],
  });
}

function createHarness() {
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
  const fillRectCalls = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineCap: '',
    lineJoin: '',
    globalAlpha: 1,
    fillRect: (...args) => fillRectCalls.push(args),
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

  const factories = new Map([
    [1, createSimpleLevel(1, 'The First Reflection', 'Beginner')],
    [2, createSimpleLevel(2, 'The Slipping Mainspring', 'Intermediate')],
    [3, createSimpleLevel(3, 'The Broken Escapement', 'Advanced')],
    [4, createSimpleLevel(4, 'The Gravity Clock', 'Expert')],
    [5, createSimpleLevel(5, 'The Horological Masterpiece', 'Final')],
  ]);
  const levelManager = createLevelManager(factories);
  const progression = createProgressionManager({ storage: createMemoryStorage() });
  const transitionOverlayEl = { hidden: true };

  const game = initGame(canvas, {
    target,
    levelManager,
    progression,
    canInteract: () => transitionOverlayEl.hidden,
    canPause: () => transitionOverlayEl.hidden,
  });

  const solveCurrent = () => {
    const mirror = game.getActiveLevel().reflectors[0];
    game.selectReflectorAt(mirror.x, mirror.y);
    for (let i = 0; i < 3; i += 1) {
      game.rotateSelectedReflector(1);
    }
    assert.equal(game.state.status, 'completed');
  };

  return {
    game,
    target,
    transitionOverlayEl,
    fillTexts,
    fillRectCalls,
    solveCurrent,
  };
}

describe('Level Completion Confetti Celebration Effects', () => {
  it('1. creates bounded party-popper confetti + golden spark particles, retires expired particles, and scales up for Level 5', () => {
    let timerCb = null;
    const cel = createCelebrationController({
      rng: () => 0.5,
      setTimer: (fn) => {
        timerCb = fn;
        return 11;
      },
      clearTimer: () => {},
    });

    assert.equal(cel.start({ final: false }), true);
    const stdState = cel.getState();
    assert.equal(stdState.active, true);
    assert.equal(stdState.isFinal, false);
    assert.equal(stdState.durationMs, DEFAULT_CELEBRATION_DURATION_MS);
    const stdCount = stdState.particleCount;
    assert.ok(stdCount > 30 && stdCount <= 100);
    assert.ok(stdState.particles.some((p) => p.kind === 'paper'));
    assert.ok(stdState.particles.some((p) => p.kind === 'spark'));
    // Re-triggering while active is ignored cleanly
    assert.equal(cel.start({ final: false }), false);

    // Step past completion and confirm particles clean up completely
    for (let i = 0; i < 20 && cel.isActive(); i += 1) {
      cel.step(0.1);
    }
    assert.equal(cel.isActive(), false);
    assert.equal(cel.getState().particleCount, 0);

    // Final Level 5 celebration has significantly larger burst and longer duration
    assert.equal(cel.start({ final: true }), true);
    const finalState = cel.getState();
    assert.equal(finalState.isFinal, true);
    assert.equal(finalState.durationMs, DEFAULT_FINAL_CELEBRATION_DURATION_MS);
    assert.ok(finalState.particleCount > stdCount);

    // Watchdog callback cleans up cleanly if frames stall
    assert.equal(typeof timerCb, 'function');
    timerCb();
    assert.equal(cel.isActive(), false);
    assert.equal(cel.getState().particleCount, 0);
  });

  it('2. plays celebration -> mandatory cinematic transition in order across Levels 1–4, blocks input/timer, and avoids duplicates', () => {
    const harness = createHarness();
    const { game, target, transitionOverlayEl, fillTexts, solveCurrent } = harness;

    let rafCount = 0;
    const queuedFrames = [];
    game.start((fn) => {
      rafCount += 1;
      queuedFrames.push(fn);
      return rafCount;
    });

    const controller = bindLevelTransitionController({
      game,
      celebration: createCelebrationController({ durationMs: 1200, finalDurationMs: 1800 }),
      transition: createLevelTransitionController({ durationMs: 1600 }),
      transitionOverlayEl,
    });

    for (let levelId = 1; levelId <= 4; levelId += 1) {
      assert.equal(game.getActiveLevel().id, levelId);
      const timerStart = game.getTimerState().remainingSeconds;
      game.update(10);
      const timerAtSolve = game.getTimerState().remainingSeconds;
      assert.equal(timerAtSolve, timerStart - 10);

      fillTexts.length = 0;
      solveCurrent();

      // Stage 1: Celebration active BEFORE cinematic transition overlay opens
      assert.equal(controller.isCelebrating(), true);
      assert.equal(controller.isTransitioning(), true);
      assert.equal(transitionOverlayEl.hidden, true);
      assert.ok(fillTexts.includes('LEVEL COMPLETED!'));
      // Duplicate completion trigger on same solved board is ignored cleanly
      assert.equal(controller.startCompletionTransition(), false);

      // Input, pause, and timer remain locked/stopped during celebration
      assert.equal(game.togglePause(), 'completed');
      const m = game.getActiveLevel().reflectors[0];
      assert.equal(game.selectReflectorAt(m.x, m.y), null);
      target.dispatch('keydown', { code: 'KeyR', key: 'r' });
      assert.equal(game.getTimerState().remainingSeconds, timerAtSolve);

      // Step through celebration frames (1200ms) -> chains automatically into cinematic transition
      let nowMs = levelId * 10000;
      for (let i = 0; i < 20 && controller.isCelebrating(); i += 1) {
        queuedFrames.shift()(nowMs);
        nowMs += 100;
      }
      assert.equal(controller.isCelebrating(), false);
      assert.equal(controller.isTransitioning(), true);
      assert.equal(transitionOverlayEl.hidden, false);
      assert.equal(game.getActiveLevel().id, levelId); // next level still hasn't loaded yet

      // Step through mandatory cinematic transition (1600ms) -> loads next level ONLY after both finish
      for (let i = 0; i < 25 && controller.isTransitioning(); i += 1) {
        queuedFrames.shift()(nowMs);
        nowMs += 100;
      }
      assert.equal(controller.isTransitioning(), false);
      assert.equal(transitionOverlayEl.hidden, true);
      assert.equal(game.getActiveLevel().id, levelId + 1);
      assert.equal(game.state.status, 'playing');
    }

    // Level 5 grand celebration + GAME COMPLETED! reveal
    fillTexts.length = 0;
    solveCurrent();
    assert.equal(controller.isCelebrating(), true);
    assert.ok(fillTexts.includes('GAME COMPLETED!'));
    assert.ok(game.getCelebrationState().particleCount > 90);

    let nowMs = 90000;
    for (let i = 0; i < 45 && controller.isTransitioning(); i += 1) {
      queuedFrames.shift()(nowMs);
      nowMs += 100;
    }

    assert.equal(controller.isTransitioning(), false);
    assert.equal(game.getActiveLevel().id, 5);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.getNextLevelUiState().showGameCompleted, true);
    assert.equal(game.getNextLevelUiState().showNextButton, false);

    // Strictly one rAF loop maintained across all 5 levels
    assert.equal(queuedFrames.length, 1);

    controller.destroy();
    game.destroy(() => {});
  });
});
