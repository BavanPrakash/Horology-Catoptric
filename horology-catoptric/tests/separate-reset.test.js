import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RESET_SCOPES,
  bindResetGameController,
  initGame,
} from '../game.js';
import {
  ACHIEVEMENTS_STORAGE_KEY,
  createAchievementManager,
} from '../src/achievements.js';
import {
  PROGRESSION_STORAGE_KEY,
  createProgressionManager,
} from '../src/progression.js';
import {
  SECRET_PROGRESSION_STORAGE_KEY,
  createSecretProgressionManager,
} from '../src/secret-progression.js';
import { getSecretChamberConfig } from '../src/levels/secret-levels.js';
import { createSunSource } from '../src/light.js';
import { createReceiver } from '../src/receivers.js';
import { createReflector } from '../src/reflectors.js';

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

function createFakeEl(initialHidden = false) {
  const listeners = new Map();
  const attrs = new Map();
  return {
    hidden: initialHidden,
    disabled: false,
    textContent: '',
    focused: false,
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k);
    },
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
      if (this.disabled || this.hidden) return;
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: this });
      }
    },
    dispatch(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) {
        fn(event);
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function createResetDialogUiStub() {
  const dialogEl = createFakeEl(true);
  const titleEl = createFakeEl(false);
  const bodyEl = createFakeEl(false);
  const optionsStepEl = createFakeEl(false);
  const confirmStepEl = createFakeEl(true);
  const summaryEl = createFakeEl(false);
  const resetGameBtn = createFakeEl(false);
  const choiceMainBtn = createFakeEl(false);
  const choiceMainDescEl = createFakeEl(false);
  const choiceSecretBtn = createFakeEl(true);
  const choiceSecretDescEl = createFakeEl(false);
  const choiceBothBtn = createFakeEl(false);
  const choiceBothDescEl = createFakeEl(false);
  const cancelBtn = createFakeEl(false);
  const backBtn = createFakeEl(false);
  const confirmBtn = createFakeEl(false);

  return {
    dialogEl,
    titleEl,
    bodyEl,
    optionsStepEl,
    confirmStepEl,
    summaryEl,
    resetGameBtn,
    choiceMainBtn,
    choiceMainDescEl,
    choiceSecretBtn,
    choiceSecretDescEl,
    choiceBothBtn,
    choiceBothDescEl,
    cancelBtn,
    backBtn,
    confirmBtn,
  };
}

function createSolvableSecretRegistry() {
  return {
    getChamberConfig(chamberId) {
      const base = getSecretChamberConfig(chamberId);
      return {
        ...base,
        sunSource: createSunSource({
          x: 340,
          y: 280,
          direction: { x: 1, y: 0 },
          maxLength: 900,
          maxReflections: 6,
          intensity: 1,
        }),
        reflectors: [
          createReflector({
            id: `sr-${chamberId}`,
            x: 460,
            y: 280,
            angle: Math.PI / 6,
            length: 60,
            thickness: 9,
            reflectivity: 0.96,
          }),
        ],
        receivers: [
          createReceiver({
            id: `srec-${chamberId}`,
            x: 460,
            y: 380,
            radius: 22,
          }),
        ],
      };
    },
  };
}

describe('Separate Adventure Reset System & Two-Step Confirmation', () => {
  it('1 & 2. exposes the exact reset choices before and after Secret Chambers unlocks', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    for (const id of [
      'reset-confirm-dialog',
      'reset-step-options',
      'reset-step-confirm',
      'btn-reset-choice-main',
      'btn-reset-choice-secret',
      'btn-reset-choice-both',
      'btn-cancel-reset',
      'btn-reset-step2-back',
      'btn-confirm-reset',
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Expected #${id} in index.html`);
    }

    // Before Secret Chambers unlock: only MAIN and BOTH choices
    const lockedStorage = createMemoryStorage();
    const { target: t1, canvas: c1 } = createHarness();
    const lockedGame = initGame(c1, { target: t1, storage: lockedStorage });
    assert.deepStrictEqual(
      lockedGame.getAvailableResetChoices().map((c) => c.scope),
      ['main', 'both']
    );

    const ui1 = createResetDialogUiStub();
    const ctrl1 = bindResetGameController({ game: lockedGame, ...ui1 });
    ui1.resetGameBtn.click();
    assert.equal(ui1.dialogEl.hidden, false);
    assert.equal(ui1.optionsStepEl.hidden, false);
    assert.equal(ui1.confirmStepEl.hidden, true);
    assert.equal(ui1.choiceMainBtn.hidden, false);
    assert.equal(ui1.choiceSecretBtn.hidden, true);
    assert.equal(ui1.choiceSecretBtn.disabled, true);
    assert.equal(ui1.choiceBothBtn.hidden, false);
    assert.match(ui1.bodyEl.textContent, /achievements remain preserved/i);
    assert.equal(ctrl1.selectScope(RESET_SCOPES.SECRET), false);
    assert.deepStrictEqual(
      lockedGame.resetGame({ confirmed: true, scope: RESET_SCOPES.SECRET }),
      { reset: false, cancelled: true }
    );
    ctrl1.destroy();
    lockedGame.destroy();

    // After Secret Chambers unlock: MAIN, SECRET, and BOTH choices
    const unlockedStorage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage: unlockedStorage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const { target: t2, canvas: c2 } = createHarness();
    const unlockedGame = initGame(c2, {
      target: t2,
      storage: unlockedStorage,
      progression: mainProg,
    });
    assert.equal(unlockedGame.isSecretChambersUnlocked(), true);
    assert.deepStrictEqual(
      unlockedGame.getAvailableResetChoices().map((c) => c.scope),
      ['main', 'secret', 'both']
    );

    const ui2 = createResetDialogUiStub();
    const ctrl2 = bindResetGameController({ game: unlockedGame, ...ui2 });
    ui2.resetGameBtn.click();
    assert.equal(ui2.choiceMainBtn.hidden, false);
    assert.equal(ui2.choiceSecretBtn.hidden, false);
    assert.equal(ui2.choiceSecretBtn.disabled, false);
    assert.equal(ui2.choiceBothBtn.hidden, false);
    ctrl2.destroy();
    unlockedGame.destroy();
  });

  it('3 & 8. RESET MAIN ADVENTURE resets Main to Level 1 while preserving Secret Chambers & achievements', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();
    secretProg.completeChamber(1);
    secretProg.completeChamber(2);
    const achievements = createAchievementManager({ storage });
    achievements.syncFromProgression(mainProg.getSnapshot());

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 4,
      progression: mainProg,
      secretProgression: secretProg,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    const ui = createResetDialogUiStub();
    const ctrl = bindResetGameController({ game, ...ui });

    // Step 1 -> choose Reset Main Adventure -> advances to Step 2 WITHOUT resetting yet
    ui.resetGameBtn.click();
    ui.choiceMainBtn.click();
    assert.equal(ctrl.getStep(), 2);
    assert.equal(ctrl.getPendingScope(), 'main');
    assert.equal(ui.confirmStepEl.hidden, false);
    assert.match(ui.summaryEl.textContent, /Secret Chambers.*preserved/i);
    assert.match(ui.summaryEl.textContent, /achievements remain preserved/i);
    assert.equal(game.progression.getHighestUnlockedLevel(), 5);

    // Step 2 -> Confirm -> resets Main only
    ui.confirmBtn.click();
    assert.equal(ui.dialogEl.hidden, true);
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(game.progression.isGameCompleted(), false);

    // Secret Chambers unlock + completed chambers 1 & 2 preserved
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2]);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 3);

    // Achievements preserved
    assert.equal(achievements.getUnlockedCount(), 7);
    assert.equal(achievements.isUnlocked('perfect_journey'), true);
    assert.ok(storage.getItem(ACHIEVEMENTS_STORAGE_KEY) !== null);

    ctrl.destroy();
    game.destroy();
  });

  it('4 & 8. RESET SECRET CHAMBERS resets Secret to Chamber 1 while preserving unlocked status, Main progress & achievements', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();
    secretProg.completeChamber(1);
    secretProg.completeChamber(2);
    secretProg.completeChamber(3);
    const achievements = createAchievementManager({ storage });
    achievements.syncFromProgression(mainProg.getSnapshot());

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 3,
      progression: mainProg,
      secretProgression: secretProg,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    const ui = createResetDialogUiStub();
    const ctrl = bindResetGameController({ game, ...ui });

    ui.resetGameBtn.click();
    ui.choiceSecretBtn.click();
    assert.equal(ctrl.getStep(), 2);
    assert.equal(ctrl.getPendingScope(), 'secret');
    assert.match(ui.summaryEl.textContent, /Chamber 1/i);
    assert.match(ui.summaryEl.textContent, /Main Adventure progress.*achievements remain preserved/i);
    // Data not wiped before Step 2 Confirm
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2, 3]);

    ui.confirmBtn.click();
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), []);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 1);
    assert.equal(game.secretProgression.isBonusCompleted(), false);

    // Main Adventure progress & achievements preserved
    assert.equal(game.progression.isGameCompleted(), true);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1, 2, 3, 4, 5]);
    assert.equal(achievements.getUnlockedCount(), 7);

    // Verify if triggered while playing Main Level 5, active Main level stays intact
    assert.ok(game.loadLevel(5, 'main'));
    game.secretProgression.completeChamber(1);
    const resMainView = game.resetGame({ confirmed: true, scope: RESET_SCOPES.SECRET });
    assert.equal(resMainView.reset, true);
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getActiveLevel().id, 5);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), []);

    ctrl.destroy();
    game.destroy();
  });

  it('5 & 8. RESET BOTH resets both adventures, locks Secret Chambers, returns to Main Level 1 & preserves achievements', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();
    secretProg.completeChamber(1);
    secretProg.completeChamber(2);
    const achievements = createAchievementManager({ storage });
    achievements.syncFromProgression(mainProg.getSnapshot());

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 2,
      progression: mainProg,
      secretProgression: secretProg,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    const ui = createResetDialogUiStub();
    const ctrl = bindResetGameController({ game, ...ui });

    ui.resetGameBtn.click();
    ui.choiceBothBtn.click();
    assert.equal(ctrl.getStep(), 2);
    assert.equal(ctrl.getPendingScope(), 'both');
    assert.match(ui.summaryEl.textContent, /lock again until all five Main Adventure/i);

    ui.confirmBtn.click();
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(game.progression.isGameCompleted(), false);

    assert.equal(game.isSecretChambersUnlocked(), false);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), []);
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(storage.getItem(SECRET_PROGRESSION_STORAGE_KEY), null);

    // Locked player cannot enter Secret Chambers after Reset Both
    assert.equal(game.enterSecretChambers(1), null);
    assert.equal(game.state.adventure, 'main');

    // Achievements survive Reset Both even across manager recreation
    assert.equal(achievements.getUnlockedCount(), 7);
    const reloadedAch = createAchievementManager({ storage });
    assert.equal(reloadedAch.getUnlockedCount(), 7);
    assert.equal(reloadedAch.isUnlocked('horological_legend'), true);
    reloadedAch.destroy();

    ctrl.destroy();
    game.destroy();
  });

  it('6 & 7. enforces explicit two-step confirmation and leaves data untouched on Step 1/Step 2 cancel or unconfirmed calls', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();
    secretProg.completeChamber(1);

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 3,
      progression: mainProg,
      secretProgression: secretProg,
    });
    const ui = createResetDialogUiStub();
    const ctrl = bindResetGameController({ game, ...ui });

    // Direct Confirm click without Step 1 selection does nothing
    ui.confirmBtn.click();
    assert.equal(game.getActiveLevel().id, 3);
    assert.equal(game.progression.getHighestUnlockedLevel(), 5);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1]);

    // Step 1 Cancel -> unchanged
    ui.resetGameBtn.click();
    ui.cancelBtn.click();
    assert.equal(ui.dialogEl.hidden, true);
    assert.equal(game.getActiveLevel().id, 3);
    assert.equal(game.progression.getHighestUnlockedLevel(), 5);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1]);

    // Step 1 -> select Both -> Step 2 Back -> returns to Step 1 without changing data
    ui.resetGameBtn.click();
    ui.choiceBothBtn.click();
    assert.equal(ctrl.getStep(), 2);
    ui.backBtn.click();
    assert.equal(ctrl.getStep(), 1);
    assert.equal(ctrl.getPendingScope(), null);
    assert.equal(ui.optionsStepEl.hidden, false);
    assert.equal(ui.confirmStepEl.hidden, true);
    assert.equal(game.progression.getHighestUnlockedLevel(), 5);
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1]);

    // Step 2 Backdrop click cancels cleanly
    ui.choiceSecretBtn.click();
    assert.equal(ctrl.getStep(), 2);
    ui.dialogEl.dispatch('click', { target: ui.dialogEl });
    assert.equal(ui.dialogEl.hidden, true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1]);

    // Direct API rejects unconfirmed / invalid resets
    assert.deepStrictEqual(game.resetGame(), { reset: false, cancelled: true });
    assert.deepStrictEqual(game.resetGame({ confirmed: false, scope: 'both' }), {
      reset: false,
      cancelled: true,
    });
    assert.deepStrictEqual(game.resetGame({ confirmed: true, scope: 'bogus' }), {
      reset: false,
      cancelled: true,
    });
    assert.equal(game.progression.getHighestUnlockedLevel(), 5);
    assert.equal(game.isSecretChambersUnlocked(), true);

    ctrl.destroy();
    game.destroy();
  });

  it('9 & 10. preserves legacy requestResetGame API, clears overlays cleanly, and creates no duplicate listeners or rAF loops', () => {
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

    // Trigger timeout state then reset via legacy boolean requestResetGame
    game.update(120);
    assert.equal(game.state.status, 'timeout');
    assert.deepStrictEqual(game.requestResetGame(() => false), {
      reset: false,
      cancelled: true,
    });
    assert.equal(game.state.status, 'timeout');

    assert.deepStrictEqual(game.requestResetGame(() => true), {
      reset: true,
      cancelled: false,
    });
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.getTimerState().remainingSeconds, 120);

    // Controller binds once and cleans up every listener cleanly
    const ui = createResetDialogUiStub();
    let beforeResetCalls = 0;
    const ctrl = bindResetGameController({
      game,
      ...ui,
      onBeforeReset: () => {
        beforeResetCalls += 1;
      },
    });

    ui.resetGameBtn.click();
    ui.choiceMainBtn.click();
    ui.confirmBtn.click();
    assert.equal(beforeResetCalls, 1);
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    ctrl.destroy();
    assert.equal(ui.resetGameBtn.listenerCount('click'), 0);
    assert.equal(ui.choiceMainBtn.listenerCount('click'), 0);
    assert.equal(ui.choiceSecretBtn.listenerCount('click'), 0);
    assert.equal(ui.choiceBothBtn.listenerCount('click'), 0);
    assert.equal(ui.cancelBtn.listenerCount('click'), 0);
    assert.equal(ui.backBtn.listenerCount('click'), 0);
    assert.equal(ui.confirmBtn.listenerCount('click'), 0);
    assert.equal(ui.dialogEl.listenerCount('click'), 0);

    game.destroy();
  });
});
