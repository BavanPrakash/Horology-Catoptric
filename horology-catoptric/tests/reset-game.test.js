import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bindResetLevelConfirmController, initGame } from '../game.js';
import { createAchievementManager } from '../src/achievements.js';
import { PROGRESSION_STORAGE_KEY } from '../src/progression.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

function createHarness() {
  const targetListeners = new Map();
  let targetAddCount = 0;
  const target = {
    addEventListener(type, fn) {
      targetAddCount += 1;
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
    get addCount() {
      return targetAddCount;
    },
  };

  const canvasListeners = new Map();
  let canvasAddCount = 0;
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

  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    addEventListener(type, fn) {
      canvasAddCount += 1;
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      canvasListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(canvasListeners.get(type) ?? [])]) {
        fn(event);
      }
    },
    get addCount() {
      return canvasAddCount;
    },
  };

  return { target, canvas };
}

function solveLevel1(target, canvas, game) {
  const [, r2] = game.getActiveLevel().reflectors;
  canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
  target.dispatch('mouseup', { button: 0 });
  for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
  }
}

describe('RESET GAME functionality (Phase 11+)', () => {
  it('exposes RESET GAME UI/confirmation state and preserves progress when cancelled', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });

    // Complete Level 1 -> Level 2 unlocked and persisted
    solveLevel1(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.getHighestUnlockedLevel(), 2);
    assert.ok(storage.getItem(PROGRESSION_STORAGE_KEY) !== null);

    // Move to Level 2 and adjust Mirror I once
    assert.equal(game.goToNextLevel()?.id, 2);
    const [m1] = game.getActiveLevel().reflectors;
    canvas.dispatch('mousedown', { button: 0, clientX: m1.x, clientY: m1.y });
    target.dispatch('mouseup', { button: 0 });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    assert.equal(game.state.actions, 1);

    // Cancel confirmation -> nothing changes
    const cancelled = game.requestResetGame(() => false);
    assert.deepStrictEqual(cancelled, { reset: false, cancelled: true });
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.state.actions, 1);
    assert.equal(game.progression.getHighestUnlockedLevel(), 2);
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.ok(storage.getItem(PROGRESSION_STORAGE_KEY) !== null);

    game.destroy();
  });

  it('clears saved progression, locks Levels 2–5, and loads clean Level 1 when confirmed (including from completion screen)', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });

    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    // Solve Level 1, advance to Level 2, and solve Level 2 (now on Level 2 completion screen, Level 3 unlocked)
    solveLevel1(target, canvas, game);
    game.goToNextLevel();
    const [m1, m2, m3] = game.getActiveLevel().reflectors;
    const rot = (m, code, key, n) => {
      canvas.dispatch('mousedown', { button: 0, clientX: m.x, clientY: m.y });
      target.dispatch('mouseup', { button: 0 });
      for (let i = 0; i < n; i += 1) {
        target.dispatch('keydown', { code, key, repeat: false });
        target.dispatch('keyup', { code, key });
      }
    };
    rot(m1, 'KeyE', 'e', 3);
    rot(m2, 'KeyE', 'e', 3);
    rot(m3, 'KeyQ', 'q', 3);

    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.getHighestUnlockedLevel(), 3);
    assert.equal(game.getNextLevelUiState().visible, true);

    // Confirm full RESET GAME while on completion screen
    const result = game.requestResetGame(() => true);
    assert.deepStrictEqual(result, { reset: true, cancelled: false });

    // Saved progression cleared from storage
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);

    // Only Level 1 unlocked; Levels 2-5 locked
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(game.progression.isLevelUnlocked(1), true);
    for (let id = 2; id <= 5; id += 1) {
      assert.equal(game.progression.isLevelUnlocked(id), false);
    }

    // Fresh Level 1 starting state restored & completion screen hidden
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.getActiveLevel().name, 'The First Reflection');
    assert.equal(game.state.currentLevel, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(game.getActiveLevel().receivers[0].illuminated, false);
    assert.equal(game.getNextLevelUiState().visible, false);

    // No duplicate listeners or animation loops
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);
    assert.equal(rafCalls, baseRaf);

    // Verify NEXT LEVEL works normally again after resetting and re-solving Level 1
    solveLevel1(target, canvas, game);
    assert.equal(game.getNextLevelUiState().nextLevel, 2);
    assert.equal(game.goToNextLevel()?.id, 2);

    game.destroy();
  });

  it('positions PAUSE, RESTART, and RESET horizontally in bottom-right dock, confirms before restarting current level, restores full timer, and preserves progression & achievements', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

    // Bottom-right cluster places Pause, Restart, and Reset side by side cleanly
    assert.match(
      html,
      /id="floating-controls-br"[\s\S]*<button[^>]*id="btn-pause"[^>]*>Pause<\/button>\s*<button[^>]*id="btn-restart"[^>]*>Restart<\/button>\s*<button[^>]*id="btn-reset-game"[^>]*>Reset<\/button>/
    );
    assert.match(html, /id="reset-level-confirm-dialog"/);
    assert.match(html, /id="btn-cancel-reset-level"/);
    assert.match(html, /id="btn-confirm-reset-level"/);
    assert.match(html, /id="reset-confirm-dialog"/);
    assert.match(html, /achievements remain preserved/i);

    const makeBtn = () => {
      const listeners = new Map();
      return {
        focused: false,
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
          for (const fn of [...(listeners.get('click') ?? [])]) fn();
        },
        listenerCount(type) {
          return listeners.get(type)?.size ?? 0;
        },
      };
    };

    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });
    const achievements = createAchievementManager({ storage });

    // Unlock Level 2 & First Steps achievement
    solveLevel1(target, canvas, game);
    achievements.recordLevelCompletion({
      levelId: 1,
      illuminatedCount: 1,
      progressionSnapshot: game.progression.getSnapshot(),
    });
    assert.equal(game.goToNextLevel()?.id, 2);
    assert.equal(game.getTimerState().remainingSeconds, 180);

    // Take an action, let timer tick down, then pause/resume cleanly
    const [m1] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(m1.x, m1.y);
    game.rotateSelectedReflector(1);
    game.update(25);
    assert.equal(game.state.actions, 1);
    assert.equal(game.getTimerState().remainingSeconds, 155);

    assert.equal(game.togglePause(), 'paused');
    assert.equal(game.togglePause(), 'playing');

    const resetLevelBtn = makeBtn();
    const confirmBtn = makeBtn();
    const cancelBtn = makeBtn();
    const dialogEl = {
      hidden: true,
      listeners: new Map(),
      addEventListener(t, fn) {
        if (!this.listeners.has(t)) this.listeners.set(t, new Set());
        this.listeners.get(t).add(fn);
      },
      removeEventListener(t, fn) {
        this.listeners.get(t)?.delete(fn);
      },
    };
    const bodyEl = { textContent: '' };

    const controller = bindResetLevelConfirmController({
      game,
      resetLevelBtn,
      dialogEl,
      bodyEl,
      confirmBtn,
      cancelBtn,
    });

    // Clicking RESET LEVEL opens confirmation dialog without resetting yet
    resetLevelBtn.click();
    assert.equal(dialogEl.hidden, false);
    assert.match(bodyEl.textContent, /Level 2/);
    assert.match(bodyEl.textContent, /03:00/);
    assert.equal(game.state.actions, 1);
    assert.equal(game.getTimerState().remainingSeconds, 155);

    // Cancelling closes dialog and leaves actions & timer untouched
    cancelBtn.click();
    assert.equal(dialogEl.hidden, true);
    assert.equal(game.state.actions, 1);
    assert.equal(game.getTimerState().remainingSeconds, 155);

    // Confirming resets only Level 2 + restores full 03:00 timer, preserving Level 2 unlock & achievements
    resetLevelBtn.click();
    confirmBtn.click();
    assert.equal(dialogEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.getTimerState().remainingSeconds, 180);
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1]);
    assert.equal(achievements.isUnlocked('first_steps'), true);

    controller.destroy();
    assert.equal(resetLevelBtn.listenerCount('click'), 0);
    assert.equal(confirmBtn.listenerCount('click'), 0);
    assert.equal(cancelBtn.listenerCount('click'), 0);
    game.destroy();
  });
});
