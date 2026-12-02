import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ACHIEVEMENTS,
  ACHIEVEMENTS_STORAGE_KEY,
  createAchievementManager,
} from '../src/achievements.js';
import { createProgressionManager } from '../src/progression.js';
import { bindAchievementsController, initGame } from '../game.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

function createHarness(options = {}) {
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

  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
  };

  const storage = options.storage ?? createMemoryStorage();
  const progression = options.progression ?? createProgressionManager({ storage });
  const game = initGame(canvas, { target, storage, progression });
  return { game, storage, target, canvas };
}

function createMockUiElement(id, hidden = true) {
  const listeners = new Map();
  let addCount = 0;
  return {
    id,
    hidden,
    textContent: '',
    innerHTML: '',
    addEventListener(type, fn) {
      addCount += 1;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    click() {
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: this, preventDefault() {}, stopPropagation() {} });
      }
    },
    focus() {},
    getListenerCount: (type) => listeners.get(type)?.size ?? 0,
    get addCount() {
      return addCount;
    },
  };
}

describe('Phase Achievement System – Persistent Achievements, Triggers & UI', () => {
  it('1. defines all 8 proposed achievements and includes UI controls & styles', () => {
    assert.equal(ACHIEVEMENTS.length, 8);
    const titles = ACHIEVEMENTS.map((a) => a.title);
    for (const expected of [
      'First Steps',
      'Spring Master',
      'Escapement Expert',
      'Gravity Master',
      'Horological Legend',
      'Light Bender',
      'Gravity Survivor',
      'Perfect Journey',
    ]) {
      assert.ok(titles.includes(expected), `Missing achievement ${expected}`);
    }

    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
    for (const id of [
      'btn-open-achievements',
      'achievements-overlay',
      'achievements-summary',
      'achievements-list',
      'btn-achievements-back',
      'achievement-toast',
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Missing DOM element #${id}`);
    }
    assert.ok(css.includes('.achievements-overlay'));
    assert.ok(css.includes('.achievement-toast'));
  });

  it('2. unlocks all 8 achievements deterministically without duplicates and persists in localStorage', () => {
    const storage = createMemoryStorage();
    let tick = 1000;
    const manager = createAchievementManager({ storage, now: () => (tick += 100) });

    const unlockFeed = [];
    manager.onUnlock((ach) => unlockFeed.push(ach.id));

    // Level 1 solves first optical puzzle + completes Level 1
    manager.recordLevelCompletion({
      levelId: 1,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1], gameCompleted: false },
    });
    assert.equal(manager.isUnlocked('first_steps'), true);
    assert.equal(manager.isUnlocked('light_bender'), true);
    assert.equal(manager.getUnlockedCount(), 2);

    // Replaying Level 1 must never duplicate unlock or emit duplicate notifications
    manager.recordLevelCompletion({
      levelId: 1,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1], gameCompleted: false },
    });
    assert.equal(unlockFeed.length, 2);

    // Complete Levels 2–5
    manager.recordLevelCompletion({
      levelId: 2,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1, 2], gameCompleted: false },
    });
    manager.recordLevelCompletion({
      levelId: 3,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1, 2, 3], gameCompleted: false },
    });
    manager.recordLevelCompletion({
      levelId: 4,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1, 2, 3, 4], gameCompleted: false },
    });
    manager.recordLevelCompletion({
      levelId: 5,
      illuminatedCount: 1,
      progressionSnapshot: { completedLevels: [1, 2, 3, 4, 5], gameCompleted: true },
    });

    assert.equal(manager.isUnlocked('spring_master'), true);
    assert.equal(manager.isUnlocked('escapement_expert'), true);
    assert.equal(manager.isUnlocked('gravity_master'), true);
    assert.equal(manager.isUnlocked('horological_legend'), true);
    assert.equal(manager.isUnlocked('perfect_journey'), true);
    assert.equal(manager.isUnlocked('gravity_survivor'), false);

    // Experience all four gravity directions (0..3)
    for (const dir of [0, 1, 2]) {
      manager.recordGravityDirection(dir);
    }
    assert.equal(manager.isUnlocked('gravity_survivor'), false);
    manager.recordGravityDirection(3);
    assert.equal(manager.isUnlocked('gravity_survivor'), true);
    assert.equal(manager.getUnlockedCount(), 8);

    // Persisted under ACHIEVEMENTS_STORAGE_KEY and survives fresh manager reload
    assert.ok(storage.getItem(ACHIEVEMENTS_STORAGE_KEY));
    const reloaded = createAchievementManager({ storage });
    assert.equal(reloaded.getUnlockedCount(), 8);
    assert.deepStrictEqual(reloaded.getSnapshot().visitedGravityDirections, [0, 1, 2, 3]);

    manager.destroy();
    reloaded.destroy();
  });

  it('3. RESET GAME clears level progression while preserving unlocked achievements', () => {
    const storage = createMemoryStorage();
    const { game } = createHarness({ storage });
    const achievements = createAchievementManager({ storage });
    const ctrl = bindAchievementsController({ game, achievements });

    // Solve Level 1 optically
    const [, r2] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(r2.x, r2.y);
    for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
      game.rotateSelectedReflector(1);
    }

    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.equal(achievements.isUnlocked('first_steps'), true);
    assert.equal(achievements.isUnlocked('light_bender'), true);

    // Confirm RESET GAME -> resets level progression back to Level 1, preserves achievements!
    const res = game.resetGame({ confirmed: true });
    assert.equal(res.reset, true);
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.progression.isLevelUnlocked(2), false);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(achievements.isUnlocked('first_steps'), true);
    assert.equal(achievements.isUnlocked('light_bender'), true);

    // Reload manager from storage -> still preserved
    const afterReload = createAchievementManager({ storage });
    assert.equal(afterReload.isUnlocked('first_steps'), true);
    assert.equal(afterReload.isUnlocked('light_bender'), true);

    ctrl.destroy();
    game.destroy();
    afterReload.destroy();
  });

  it('4. queues sequential toast notifications, supports Main Menu navigation, and cleans up timers/listeners', () => {
    const storage = createMemoryStorage();
    const { game } = createHarness({ storage });
    const achievements = createAchievementManager({ storage });

    const achievementsOverlayEl = createMockUiElement('achievements-overlay', true);
    const mainMenuOverlayEl = createMockUiElement('main-menu-overlay', false);
    const openAchievementsBtn = createMockUiElement('btn-open-achievements', false);
    const backFromAchievementsBtn = createMockUiElement('btn-achievements-back', false);
    const listEl = createMockUiElement('achievements-list', false);
    const summaryEl = createMockUiElement('achievements-summary', false);
    const toastEl = createMockUiElement('achievement-toast', true);
    const toastBadgeEl = createMockUiElement('achievement-toast-badge', false);
    const toastTitleEl = createMockUiElement('achievement-toast-title', false);
    const toastDescEl = createMockUiElement('achievement-toast-desc', false);

    const timers = new Map();
    const clearedTimers = [];
    let nextTimerId = 1;

    const ctrl = bindAchievementsController({
      game,
      achievements,
      achievementsOverlayEl,
      mainMenuOverlayEl,
      openAchievementsBtn,
      backFromAchievementsBtn,
      listEl,
      summaryEl,
      toastEl,
      toastBadgeEl,
      toastTitleEl,
      toastDescEl,
      setTimer: (fn) => {
        const id = nextTimerId++;
        timers.set(id, fn);
        return id;
      },
      clearTimer: (id) => {
        clearedTimers.push(id);
        timers.delete(id);
      },
    });

    // Main Menu -> Achievements -> Back navigation
    assert.equal(openAchievementsBtn.textContent, 'Achievements (0/8)');
    openAchievementsBtn.click();
    assert.equal(mainMenuOverlayEl.hidden, true);
    assert.equal(achievementsOverlayEl.hidden, false);
    assert.ok(listEl.innerHTML.includes('First Steps'));

    backFromAchievementsBtn.click();
    assert.equal(achievementsOverlayEl.hidden, true);
    assert.equal(mainMenuOverlayEl.hidden, false);

    // Solve Level 1 -> triggers First Steps + Light Bender sequentially without overlapping
    const [, r2] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(r2.x, r2.y);
    for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
      game.rotateSelectedReflector(1);
    }

    assert.equal(openAchievementsBtn.textContent, 'Achievements (2/8)');
    assert.equal(toastEl.hidden, false);
    assert.equal(toastTitleEl.textContent, 'First Steps');

    // Fire timer 1 -> transitions to queued Light Bender toast
    const [firstId, firstCb] = [...timers.entries()][0];
    timers.delete(firstId);
    firstCb();
    assert.equal(toastEl.hidden, false);
    assert.equal(toastTitleEl.textContent, 'Light Bender');

    // Destroy clears pending toast timer and button listeners cleanly
    ctrl.destroy();
    game.destroy();
    assert.equal(clearedTimers.length, 1);
    assert.equal(openAchievementsBtn.getListenerCount('click'), 0);
    assert.equal(backFromAchievementsBtn.getListenerCount('click'), 0);
  });

  it('5. integrates 4-direction gravity rotations from gameplay actions into Gravity Survivor', () => {
    const storage = createMemoryStorage();
    const { game } = createHarness({ storage });
    const achievements = createAchievementManager({ storage });
    const ctrl = bindAchievementsController({ game, achievements });

    const [r1] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(r1.x, r1.y);

    // Perform 15 non-solving actions on r1 (cycles 0 -> 1 -> 2 -> 3)
    for (let i = 0; i < 15; i += 1) {
      game.rotateSelectedReflector(i % 2 === 0 ? -1 : 1);
    }

    assert.equal(game.getGravityState().direction, 3);
    assert.equal(achievements.isUnlocked('gravity_survivor'), true);

    ctrl.destroy();
    game.destroy();
  });

  it('6. handles corrupted or restricted localStorage safely', () => {
    const badStorage = createMemoryStorage({ [ACHIEVEMENTS_STORAGE_KEY]: '{not-valid-json' });
    const mgr = createAchievementManager({ storage: badStorage });
    assert.equal(mgr.getUnlockedCount(), 0);
    assert.doesNotThrow(() => mgr.unlock('nonexistent_id'));
    assert.equal(mgr.isUnlocked('nonexistent_id'), false);
    mgr.destroy();
  });
});
