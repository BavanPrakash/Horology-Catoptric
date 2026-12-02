import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESSION_STORAGE_KEY,
  TOTAL_LEVELS,
  createProgressionManager,
} from '../src/progression.js';
import { initGame } from '../game.js';

function createMemoryStorage(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    _store: store,
  };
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

  const canvasListeners = new Map();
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

function solveLevel2(target, canvas, game) {
  const [r1, r2, r3] = game.getActiveLevel().reflectors;
  const rot = (m, code, key, n) => {
    canvas.dispatch('mousedown', { button: 0, clientX: m.x, clientY: m.y });
    target.dispatch('mouseup', { button: 0 });
    for (let i = 0; i < n; i += 1) {
      target.dispatch('keydown', { code, key, repeat: false });
      target.dispatch('keyup', { code, key });
    }
  };
  rot(r1, 'KeyE', 'e', 3);
  rot(r2, 'KeyE', 'e', 3);
  rot(r3, 'KeyQ', 'q', 3);
}

describe('Sequential Level Unlocking System (src/progression.js)', () => {
  it('unlocks only Level 1 initially and keeps Levels 2–5 locked', () => {
    const storage = createMemoryStorage();
    const progression = createProgressionManager({ storage });

    assert.equal(TOTAL_LEVELS, 5);
    assert.equal(progression.getHighestUnlockedLevel(), 1);
    assert.equal(progression.isLevelUnlocked(1), true);
    assert.equal(progression.isLevelUnlocked(2), false);
    assert.equal(progression.isLevelUnlocked(3), false);
    assert.equal(progression.isLevelUnlocked(4), false);
    assert.equal(progression.isLevelUnlocked(5), false);
    assert.equal(progression.isGameCompleted(), false);
  });

  it('enforces sequential unlocking across Levels 1–5 and marks game completed on Level 5', () => {
    const storage = createMemoryStorage();
    const progression = createProgressionManager({ storage });

    // Completing locked level 3 directly must be rejected
    assert.equal(progression.completeLevel(3).changed, false);
    assert.equal(progression.getHighestUnlockedLevel(), 1);

    // Level 1 completion unlocks Level 2 only (Level 3 stays locked)
    const r1 = progression.completeLevel(1);
    assert.equal(r1.changed, true);
    assert.equal(r1.newlyUnlockedLevel, 2);
    assert.equal(progression.getHighestUnlockedLevel(), 2);
    assert.equal(progression.isLevelUnlocked(2), true);
    assert.equal(progression.isLevelUnlocked(3), false);

    // Repeated Level 1 completion must NOT unlock Level 3
    const r1Again = progression.completeLevel(1);
    assert.equal(r1Again.changed, false);
    assert.equal(progression.getHighestUnlockedLevel(), 2);
    assert.equal(progression.isLevelUnlocked(3), false);

    // Level 2 -> unlocks 3; Level 3 -> unlocks 4; Level 4 -> unlocks 5; Level 5 -> gameCompleted
    assert.equal(progression.completeLevel(2).newlyUnlockedLevel, 3);
    assert.equal(progression.isLevelUnlocked(4), false);
    assert.equal(progression.completeLevel(3).newlyUnlockedLevel, 4);
    assert.equal(progression.isLevelUnlocked(5), false);
    assert.equal(progression.completeLevel(4).newlyUnlockedLevel, 5);
    assert.equal(progression.isGameCompleted(), false);

    const r5 = progression.completeLevel(5);
    assert.equal(r5.changed, true);
    assert.equal(r5.newlyUnlockedLevel, null);
    assert.equal(progression.isGameCompleted(), true);
  });

  it('persists unlocked progress across reloads and rejects invalid or corrupted saved data', () => {
    const storage = createMemoryStorage();
    const firstSession = createProgressionManager({ storage });
    firstSession.completeLevel(1);
    firstSession.completeLevel(2);

    // New instance simulates browser reload
    const reloaded = createProgressionManager({ storage });
    assert.equal(reloaded.getHighestUnlockedLevel(), 3);
    assert.deepStrictEqual(reloaded.getCompletedLevels(), [1, 2]);
    assert.equal(reloaded.isLevelUnlocked(3), true);
    assert.equal(reloaded.isLevelUnlocked(4), false);

    // Corrupted / tampered storage cases all safely fall back to Level 1 only
    const corruptedPayloads = [
      'not-valid-json{{{',
      '12345',
      JSON.stringify({ highestUnlockedLevel: 5 }), // missing completedLevels!
      JSON.stringify({ highestUnlockedLevel: 5, completedLevels: [1, 4] }), // non-sequential skip!
      JSON.stringify({ highestUnlockedLevel: 99, completedLevels: [1, 2, 3, 4, 5] }),
      JSON.stringify({ highestUnlockedLevel: 'all', completedLevels: 'yes' }),
    ];

    for (const payload of corruptedPayloads) {
      const badStorage = createMemoryStorage({ [PROGRESSION_STORAGE_KEY]: payload });
      const safe = createProgressionManager({ storage: badStorage });
      assert.equal(safe.getHighestUnlockedLevel(), 1);
      assert.deepStrictEqual(safe.getCompletedLevels(), []);
      assert.equal(safe.isLevelUnlocked(2), false);
    }
  });
});

describe('Game integration with Sequential Level Unlocking', () => {
  it('blocks direct loading of locked levels and unlocks Level 2 upon Level 1 completion', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });

    // Direct load of locked Level 2 must fail and remain on Level 1
    assert.equal(game.loadLevel(2), null);
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.currentLevel, 1);
    assert.match(game.getUnlockNotice(), /complete the previous level/i);

    // Direct initGame with locked levelId: 2 falls back safely to Level 1
    const blockedInit = initGame(createHarness().canvas, {
      storage: createMemoryStorage(),
      levelId: 2,
    });
    assert.equal(blockedInit.getActiveLevel().id, 1);
    blockedInit.destroy();

    // Solving Level 1 unlocks Level 2, preserves completed status, and notifies user
    solveLevel1(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.equal(game.progression.isLevelUnlocked(3), false);
    assert.match(game.getUnlockNotice(), /level 2 unlocked/i);

    // Restarting Level 1 must NOT erase unlocked Level 2 progression
    game.resetLevel();
    assert.equal(game.state.status, 'playing');
    assert.equal(game.progression.isLevelUnlocked(2), true);

    // Now Level 2 can be entered and completed to unlock Level 3
    const loaded2 = game.loadLevel(2);
    assert.equal(loaded2?.id, 2);
    assert.equal(game.getActiveLevel().id, 2);

    solveLevel2(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(3), true);
    assert.equal(game.progression.isLevelUnlocked(4), false);

    // Verify persisted progress survives fresh initGame reload
    game.destroy();
    const reloadedGame = initGame(createHarness().canvas, { storage });
    assert.equal(reloadedGame.progression.getHighestUnlockedLevel(), 3);
    assert.ok(reloadedGame.loadLevel(2));
    reloadedGame.destroy();
  });
});
