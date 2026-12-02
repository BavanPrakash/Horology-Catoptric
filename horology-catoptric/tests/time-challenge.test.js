import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  bindLevelTransitionController,
  bindTimeChallengeController,
  initGame,
} from '../game.js';
import {
  GAME_MODES,
  LEVEL_TIME_LIMITS_SECONDS,
  formatCountdown,
  getLevelTimeLimitSeconds,
  getTimerWarningLevel,
} from '../src/timer.js';
import { createLevelManager } from '../src/levels/index.js';
import { createProgressionManager } from '../src/progression.js';
import { createSunSource } from '../src/light.js';
import { createReflector } from '../src/reflectors.js';
import { createReceiver } from '../src/receivers.js';
import { createLevelTransitionController } from '../src/transition.js';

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
    focused: false,
    textContent: '',
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    focus() {
      this.focused = true;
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
        id: `t${id}-r1`,
        x: 460,
        y: 280,
        angle: Math.PI / 6, // +3 CW solves receiver below at (460, 380)
        length: 60,
      }),
    ],
    receivers: [
      createReceiver({
        id: `t${id}-rec1`,
        x: 460,
        y: 380,
        radius: 22,
      }),
    ],
    obstacles: [],
    decorativeObjects: [],
  });
}

function createTestHarness({ gameMode = GAME_MODES.TIMED, storage = createMemoryStorage() } = {}) {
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
    fillText: () => {},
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
  const progression = createProgressionManager({ storage });
  const transitionOverlayEl = { hidden: true };
  const timeoutOverlayEl = { hidden: true };

  const game = initGame(canvas, {
    target,
    levelManager,
    progression,
    gameMode,
    canInteract: () => transitionOverlayEl.hidden && timeoutOverlayEl.hidden,
    canPause: () => transitionOverlayEl.hidden && timeoutOverlayEl.hidden,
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
    storage,
    progression,
    transitionOverlayEl,
    timeoutOverlayEl,
    solveCurrent,
  };
}

describe('Time Challenge Mode & Countdown Timer', () => {
  it('1. verifies exact confirmed time limits for Levels 1–5 and warning formatting', () => {
    assert.deepStrictEqual(LEVEL_TIME_LIMITS_SECONDS, {
      1: 120,
      2: 180,
      3: 240,
      4: 300,
      5: 360,
    });
    assert.equal(formatCountdown(getLevelTimeLimitSeconds(1)), '02:00');
    assert.equal(formatCountdown(getLevelTimeLimitSeconds(2)), '03:00');
    assert.equal(formatCountdown(getLevelTimeLimitSeconds(3)), '04:00');
    assert.equal(formatCountdown(getLevelTimeLimitSeconds(4)), '05:00');
    assert.equal(formatCountdown(getLevelTimeLimitSeconds(5)), '06:00');
    assert.equal(formatCountdown(-5), '00:00');
    assert.equal(getTimerWarningLevel(31), 'normal');
    assert.equal(getTimerWarningLevel(30), 'warning');
    assert.equal(getTimerWarningLevel(10), 'critical');

    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.match(html, /id="btn-mode-classic"/);
    assert.match(html, /id="btn-mode-timed"/);
    assert.match(html, /id="hud-timer-chip"/);
    assert.match(html, /id="hud-timer"/);
    assert.match(html, /id="floating-hud-tr"[\s\S]*id="hud-timer-chip"/);
    assert.match(html, /id="timeout-overlay"/);
    assert.match(html, /id="btn-timeout-retry"/);
    assert.match(html, /id="btn-timeout-menu"/);
    assert.match(css, /\.hud-timer-badge\.is-warning/);
    assert.match(css, /\.hud-timer-badge\.is-critical/);
  });

  it('2 & 3 & 4. Classic Mode has no countdown while Time Challenge starts & decrements accurately', () => {
    const classicHarness = createTestHarness({ gameMode: GAME_MODES.CLASSIC });
    assert.equal(classicHarness.game.getGameMode(), GAME_MODES.CLASSIC);
    assert.equal(classicHarness.game.getTimerState().enabled, false);
    assert.equal(classicHarness.game.getTimerState().remainingSeconds, null);

    let classicTimeoutCount = 0;
    classicHarness.game.onTimeout(() => {
      classicTimeoutCount += 1;
    });
    for (let i = 0; i < 600; i += 1) {
      classicHarness.game.update(1);
    }
    assert.equal(classicHarness.game.state.status, 'playing');
    assert.equal(classicTimeoutCount, 0);
    classicHarness.game.destroy();

    const timedHarness = createTestHarness({ gameMode: GAME_MODES.TIMED });
    assert.equal(timedHarness.game.getGameMode(), GAME_MODES.TIMED);
    assert.equal(timedHarness.game.getTimerState().enabled, true);
    assert.equal(timedHarness.game.getTimerState().remainingSeconds, 120);
    assert.equal(timedHarness.game.getTimerState().formatted, '02:00');

    timedHarness.game.update(25);
    assert.equal(timedHarness.game.getTimerState().remainingSeconds, 95);
    assert.equal(timedHarness.game.getTimerState().formatted, '01:35');
    assert.equal(timedHarness.game.getTimerState().warningLevel, 'normal');

    timedHarness.game.update(65); // 30s remaining -> warning
    assert.equal(timedHarness.game.getTimerState().remainingSeconds, 30);
    assert.equal(timedHarness.game.getTimerState().warningLevel, 'warning');

    timedHarness.game.update(20); // 10s remaining -> critical
    assert.equal(timedHarness.game.getTimerState().remainingSeconds, 10);
    assert.equal(timedHarness.game.getTimerState().warningLevel, 'critical');
    timedHarness.game.destroy();
  });

  it('5 & 6 & 7. Pause freezes timer, Resume continues, and Restart restores full level time', () => {
    const harness = createTestHarness({ gameMode: GAME_MODES.TIMED });
    const { game } = harness;

    game.update(18);
    assert.equal(game.getTimerState().remainingSeconds, 102);

    assert.equal(game.togglePause(), 'paused');
    game.update(40);
    assert.equal(game.getTimerState().remainingSeconds, 102);

    assert.equal(game.togglePause(), 'playing');
    game.update(12);
    assert.equal(game.getTimerState().remainingSeconds, 90);

    // Hazard reset with preserveTimer preserves remaining countdown time
    game.resetLevel({ preserveCollisionFlash: true, preserveTimer: true });
    assert.equal(game.getTimerState().remainingSeconds, 90);

    // Explicit Restart Level restores full 120s for Level 1
    game.resetLevel();
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getTimerState().remainingSeconds, 120);
    assert.equal(game.getTimerState().formatted, '02:00');
    game.destroy();
  });

  it('8 & 9. Level completion stops timer and cinematic transitions do not consume gameplay time', () => {
    const harness = createTestHarness({ gameMode: GAME_MODES.TIMED });
    const { game, transitionOverlayEl, solveCurrent } = harness;

    game.update(15);
    assert.equal(game.getTimerState().remainingSeconds, 105);

    solveCurrent();
    assert.equal(game.state.status, 'completed');
    game.update(30);
    assert.equal(game.getTimerState().remainingSeconds, 105);

    let rafCount = 0;
    const queued = [];
    game.start((fn) => {
      rafCount += 1;
      queued.push(fn);
      return rafCount;
    });

    const controller = bindLevelTransitionController({
      game,
      transition: createLevelTransitionController({ durationMs: 2400 }),
      transitionOverlayEl,
    });

    assert.equal(controller.startNextLevelTransition(), true);
    assert.equal(transitionOverlayEl.hidden, false);

    // Drive through entire 2.4s cinematic transition cleanly
    let nowMs = 1000;
    for (let i = 0; i < 30 && controller.isTransitioning(); i += 1) {
      queued.shift()(nowMs);
      nowMs += 100;
    }

    assert.equal(controller.isTransitioning(), false);
    assert.equal(transitionOverlayEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 2);
    // Level 2 starts with full 180s (03:00), zero seconds lost to the 2.4s cinematic transition
    assert.equal(game.getTimerState().timeLimitSeconds, 180);
    assert.equal(game.getTimerState().remainingSeconds, 180);
    assert.equal(game.getTimerState().formatted, '03:00');

    controller.destroy();
    game.destroy(() => {});
  });

  it('10 & 11 & 12. Timeout triggers once, RETRY restores full time, and saved progression is preserved across modes', () => {
    const storage = createMemoryStorage();
    const harness = createTestHarness({ gameMode: GAME_MODES.TIMED, storage });
    const { game, timeoutOverlayEl, solveCurrent } = harness;

    const classicModeBtn = createFakeButton();
    const timedModeBtn = createFakeButton();
    const timeoutSubtitleEl = { textContent: '' };
    const retryBtn = createFakeButton();
    const mainMenuBtn = createFakeButton();
    let mainMenuOpened = 0;

    const tcController = bindTimeChallengeController({
      game,
      classicModeBtn,
      timedModeBtn,
      timeoutOverlayEl,
      timeoutSubtitleEl,
      retryBtn,
      mainMenuBtn,
      onOpenMainMenu: () => {
        mainMenuOpened += 1;
      },
    });

    // Solve Level 1 so Level 2 unlocks cleanly in Time Challenge Mode
    solveCurrent();
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.notEqual(game.goToNextLevel(), null);
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.getTimerState().remainingSeconds, 180);

    // Switching mode in Menu does NOT reset saved progression (Level 2 stays unlocked)
    classicModeBtn.click();
    assert.equal(game.getGameMode(), GAME_MODES.CLASSIC);
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1]);

    timedModeBtn.click();
    assert.equal(game.getGameMode(), GAME_MODES.TIMED);
    assert.equal(game.getTimerState().remainingSeconds, 180);

    let timeoutEvents = 0;
    game.onTimeout(() => {
      timeoutEvents += 1;
    });

    // Advance past 180s to trigger timeout once
    game.update(179.5);
    assert.equal(game.state.status, 'playing');
    assert.equal(timeoutEvents, 0);

    game.update(5); // overshoot beyond 0 -> must clamp to 0 & fire only once
    assert.equal(game.state.status, 'timeout');
    assert.equal(game.getTimerState().remainingSeconds, 0);
    assert.equal(game.getTimerState().formatted, '00:00');
    assert.equal(timeoutEvents, 1);
    assert.equal(timeoutOverlayEl.hidden, false);
    assert.match(timeoutSubtitleEl.textContent, /03:00/);

    // Subsequent updates & player interactions are blocked
    game.update(10);
    assert.equal(timeoutEvents, 1);
    assert.equal(game.togglePause(), 'timeout');
    const mirror = game.getActiveLevel().reflectors[0];
    assert.equal(game.selectReflectorAt(mirror.x, mirror.y), null);

    // RETRY button restores Level 2 full 180s time and resumes play cleanly
    retryBtn.click();
    assert.equal(timeoutOverlayEl.hidden, true);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getTimerState().remainingSeconds, 180);

    // Timeout again -> MAIN MENU opens cleanly
    game.update(180);
    assert.equal(game.state.status, 'timeout');
    mainMenuBtn.click();
    assert.equal(timeoutOverlayEl.hidden, true);
    assert.equal(mainMenuOpened, 1);

    // Confirm remaining Levels 3, 4, 5 get 240s, 300s, 360s when entered
    game.resetLevel();
    solveCurrent();
    game.goToNextLevel();
    assert.equal(game.getActiveLevel().id, 3);
    assert.equal(game.getTimerState().remainingSeconds, 240);

    solveCurrent();
    game.goToNextLevel();
    assert.equal(game.getActiveLevel().id, 4);
    assert.equal(game.getTimerState().remainingSeconds, 300);

    solveCurrent();
    game.goToNextLevel();
    assert.equal(game.getActiveLevel().id, 5);
    assert.equal(game.getTimerState().remainingSeconds, 360);

    // Complete Level 5 -> stops timer on Level 5
    game.update(10);
    solveCurrent();
    game.update(20);
    assert.equal(game.getTimerState().remainingSeconds, 350);

    // RESET GAME resets progression back to Level 1 while preserving mode timer reset
    game.resetGame({ confirmed: true });
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.getTimerState().remainingSeconds, 120);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);

    tcController.destroy();
    assert.equal(classicModeBtn.listenerCount('click'), 0);
    assert.equal(timedModeBtn.listenerCount('click'), 0);
    assert.equal(retryBtn.listenerCount('click'), 0);
    assert.equal(mainMenuBtn.listenerCount('click'), 0);
    game.destroy();
  });
});
