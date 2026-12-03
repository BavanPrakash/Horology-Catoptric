import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RESET_SCOPES,
  bindResetGameConfirmController,
  bindResetLevelConfirmController,
  initGame,
} from '../game.js';
import { ACHIEVEMENTS_STORAGE_KEY, createAchievementManager } from '../src/achievements.js';
import { PROGRESSION_STORAGE_KEY, createProgressionManager } from '../src/progression.js';
import {
  SECRET_PROGRESSION_STORAGE_KEY,
  createSecretProgressionManager,
} from '../src/secret-progression.js';
import { getSecretChamberConfig } from '../src/levels/secret-levels.js';
import { createSunSource } from '../src/light.js';
import { createReflector } from '../src/reflectors.js';
import { createReceiver } from '../src/receivers.js';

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

function createInteractiveMockEl(initialHidden = false) {
  const listeners = new Map();
  let addCount = 0;
  return {
    hidden: initialHidden,
    disabled: false,
    focused: false,
    textContent: '',
    addEventListener(type, fn) {
      addCount += 1;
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
    dispatchBackdropClick() {
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: this });
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
    get addCount() {
      return addCount;
    },
  };
}

function createResetDialogDomHarness() {
  return {
    resetGameBtn: createInteractiveMockEl(false),
    dialogEl: createInteractiveMockEl(true),
    titleEl: { textContent: '' },
    bodyEl: { textContent: '' },
    stepSelectEl: createInteractiveMockEl(false),
    stepConfirmEl: createInteractiveMockEl(true),
    warningEl: { textContent: '' },
    resetMainBtn: createInteractiveMockEl(false),
    resetMainDescEl: { textContent: '' },
    resetSecretBtn: createInteractiveMockEl(true),
    resetSecretDescEl: { textContent: '' },
    resetBothBtn: createInteractiveMockEl(false),
    resetBothDescEl: { textContent: '' },
    cancelStep1Btn: createInteractiveMockEl(false),
    confirmFinalBtn: createInteractiveMockEl(false),
    backStep2Btn: createInteractiveMockEl(false),
    cancelStep2Btn: createInteractiveMockEl(false),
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
        }),
        reflectors: [
          createReflector({
            id: `reset-secret-${chamberId}-r1`,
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
            id: `reset-secret-${chamberId}-rec1`,
            x: 460,
            y: 380,
            radius: 22,
          }),
        ],
      };
    },
  };
}

function createCompletedMainAndPartialSecret(storage) {
  const main = createProgressionManager({ storage });
  for (let i = 1; i <= 5; i += 1) main.completeLevel(i);
  const secret = createSecretProgressionManager({ storage });
  secret.unlockBonusAdventure();
  secret.completeChamber(1);
  secret.completeChamber(2);
  const ach = createAchievementManager({ storage });
  ach.unlock('first_steps', { silent: true });
  ach.unlock('horological_legend', { silent: true });
  ach.unlock('perfect_journey', { silent: true });
  return { main, secret, ach };
}

describe('Separate Adventure Reset System & Two-Step Confirmation', () => {
  it('1 & 2. verifies two-step HTML structure and locked vs unlocked dialog choices', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    assert.match(html, /id="btn-confirm-reset"[\s\S]*RESET MAIN ADVENTURE/);
    assert.match(html, /id="btn-reset-secret"[\s\S]*RESET SECRET CHAMBERS/);
    assert.match(html, /id="btn-reset-both"[\s\S]*RESET BOTH/);
    assert.match(html, /id="btn-cancel-reset"[\s\S]*CANCEL/);
    assert.match(html, /id="btn-confirm-reset-final"[\s\S]*CONFIRM/);
    assert.match(html, /id="btn-back-reset"[\s\S]*BACK/);
    assert.match(html, /id="btn-cancel-reset-confirm"[\s\S]*CANCEL/);

    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const lockedGame = initGame(canvas, { target, storage });
    const domLocked = createResetDialogDomHarness();
    const ctrlLocked = bindResetGameConfirmController({ game: lockedGame, ...domLocked });

    // Before Secret Chambers unlocks: RESET MAIN ADVENTURE, RESET BOTH, CANCEL visible; RESET SECRET CHAMBERS hidden & disabled
    domLocked.resetGameBtn.click();
    assert.equal(domLocked.dialogEl.hidden, false);
    assert.equal(domLocked.stepSelectEl.hidden, false);
    assert.equal(domLocked.stepConfirmEl.hidden, true);
    assert.equal(domLocked.resetMainBtn.hidden, false);
    assert.equal(domLocked.resetBothBtn.hidden, false);
    assert.equal(domLocked.cancelStep1Btn.hidden, false);
    assert.equal(domLocked.resetSecretBtn.hidden, true);
    assert.equal(domLocked.resetSecretBtn.disabled, true);
    assert.equal(ctrlLocked.selectScope(RESET_SCOPES.SECRET), false);
    assert.equal(lockedGame.resetGame({ confirmed: true, scope: RESET_SCOPES.SECRET }).reset, false);

    ctrlLocked.destroy();
    lockedGame.destroy();

    // After Secret Chambers unlocks: all 4 choices are visible & enabled
    const s2 = createMemoryStorage();
    createCompletedMainAndPartialSecret(s2);
    const { target: t2, canvas: c2 } = createHarness();
    const unlockedGame = initGame(c2, { target: t2, storage: s2 });
    const domUnlocked = createResetDialogDomHarness();
    const ctrlUnlocked = bindResetGameConfirmController({ game: unlockedGame, ...domUnlocked });

    domUnlocked.resetGameBtn.click();
    assert.equal(domUnlocked.dialogEl.hidden, false);
    assert.equal(domUnlocked.resetMainBtn.hidden, false);
    assert.equal(domUnlocked.resetSecretBtn.hidden, false);
    assert.equal(domUnlocked.resetSecretBtn.disabled, false);
    assert.equal(domUnlocked.resetBothBtn.hidden, false);
    assert.equal(domUnlocked.cancelStep1Btn.hidden, false);

    ctrlUnlocked.destroy();
    unlockedGame.destroy();
  });

  it('3, 6, 7 & 8. RESET MAIN ADVENTURE requires two-step confirm, preserves Secret Chambers & achievements, and supports Back/Cancel cleanly', () => {
    const storage = createMemoryStorage();
    const { ach } = createCompletedMainAndPartialSecret(storage);
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });
    const dom = createResetDialogDomHarness();
    let completeCount = 0;
    const ctrl = bindResetGameConfirmController({
      game,
      ...dom,
      onResetComplete: () => {
        completeCount += 1;
      },
    });

    // Requires explicit confirmation at API level
    assert.deepStrictEqual(game.resetGame({ scope: RESET_SCOPES.BOTH }), {
      reset: false,
      cancelled: true,
    });
    assert.equal(game.progression.isGameCompleted(), true);
    assert.equal(game.secretProgression.isUnlocked(), true);

    // Step 1 click does NOT execute reset yet -> advances to Step 2
    dom.resetGameBtn.click();
    dom.resetMainBtn.click();
    assert.equal(dom.dialogEl.hidden, false);
    assert.equal(dom.stepSelectEl.hidden, true);
    assert.equal(dom.stepConfirmEl.hidden, false);
    assert.match(dom.titleEl.textContent, /Main Adventure/i);
    assert.match(dom.bodyEl.textContent, /Secret Chambers.*remain preserved/i);
    assert.match(dom.warningEl.textContent, /Achievements are never deleted/i);
    assert.equal(game.progression.isGameCompleted(), true);
    assert.equal(completeCount, 0);

    // BACK returns to Step 1 without changing data
    dom.backStep2Btn.click();
    assert.equal(dom.stepSelectEl.hidden, false);
    assert.equal(dom.stepConfirmEl.hidden, true);
    assert.equal(game.progression.isGameCompleted(), true);

    // CANCEL from Step 2 closes dialog without changing data
    dom.resetMainBtn.click();
    dom.cancelStep2Btn.click();
    assert.equal(dom.dialogEl.hidden, true);
    assert.equal(game.progression.isGameCompleted(), true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2]);

    // Confirm Step 2 for RESET MAIN ADVENTURE -> Main resets to Level 1; Secret Chambers & achievements stay intact
    dom.resetGameBtn.click();
    dom.resetMainBtn.click();
    dom.confirmFinalBtn.click();

    assert.equal(completeCount, 1);
    assert.equal(dom.dialogEl.hidden, true);
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(game.progression.isGameCompleted(), false);

    // Secret Chambers unlock & [1, 2] progress preserved!
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2]);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 3);

    // Achievements preserved in storage & manager!
    assert.equal(ach.isUnlocked('first_steps'), true);
    assert.equal(ach.isUnlocked('horological_legend'), true);
    assert.equal(ach.isUnlocked('perfect_journey'), true);
    assert.ok(storage.getItem(ACHIEVEMENTS_STORAGE_KEY) !== null);
    assert.equal(createAchievementManager({ storage }).getUnlockedCount(), 3);

    ctrl.destroy();
    game.destroy();
  });

  it('4 & 8. RESET SECRET CHAMBERS resets bonus progress to Chamber 1 while preserving unlocked status, Main progress & achievements', () => {
    const storage = createMemoryStorage();
    createCompletedMainAndPartialSecret(storage);
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 3,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.state.currentLevel, 3);

    const dom = createResetDialogDomHarness();
    const ctrl = bindResetGameConfirmController({ game, ...dom });

    dom.resetGameBtn.click();
    dom.resetSecretBtn.click();
    assert.equal(dom.stepConfirmEl.hidden, false);
    assert.match(dom.titleEl.textContent, /Secret Chambers/i);
    assert.match(dom.bodyEl.textContent, /Chamber 1/i);
    assert.match(dom.warningEl.textContent, /Achievements are never deleted/i);
    // Not reset yet prior to Step 2 confirm
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2]);

    dom.confirmFinalBtn.click();

    // Secret Chambers reset to Chamber 1, still unlocked
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 1);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), []);
    assert.equal(game.secretProgression.isBonusCompleted(), false);

    // Main Adventure progress & achievements completely preserved
    assert.equal(game.progression.isGameCompleted(), true);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1, 2, 3, 4, 5]);
    assert.equal(createAchievementManager({ storage }).getUnlockedCount(), 3);

    ctrl.destroy();
    game.destroy();
  });

  it('5, 8, 9 & 10. RESET BOTH resets both adventures, relocks Secret Chambers, preserves achievements, closes overlays, and leaks zero listeners/loops', () => {
    const storage = createMemoryStorage();
    createCompletedMainAndPartialSecret(storage);
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 2,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });

    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetAdd = target.addCount;
    const baseCanvasAdd = canvas.addCount;

    // Force Secret Chamber 2 into completed state so stale completion overlay state exists
    const [mirror] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(mirror.x, mirror.y);
    for (let i = 0; i < 3; i += 1) game.rotateSelectedReflector(1);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.getNextLevelUiState().visible, true);

    const dom = createResetDialogDomHarness();
    let beforeExecCalled = 0;
    let afterResetScope = null;
    const ctrl = bindResetGameConfirmController({
      game,
      ...dom,
      onBeforeExecute: () => {
        beforeExecCalled += 1;
      },
      onResetComplete: ({ scope }) => {
        afterResetScope = scope;
      },
    });

    // Repeated open/back/cancel cycles before confirming
    dom.resetGameBtn.click();
    dom.resetBothBtn.click();
    dom.backStep2Btn.click();
    dom.cancelStep1Btn.click();
    assert.equal(beforeExecCalled, 0);

    // Confirm RESET BOTH
    dom.resetGameBtn.click();
    dom.resetBothBtn.click();
    assert.match(dom.titleEl.textContent, /Both Adventures/i);
    assert.match(dom.warningEl.textContent, /Achievements are never deleted/i);
    dom.confirmFinalBtn.click();

    assert.equal(beforeExecCalled, 1);
    assert.equal(afterResetScope, RESET_SCOPES.BOTH);

    // Exited Secret Chambers cleanly into clean Main Level 1 with stale completion cleared
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getNextLevelUiState().visible, false);

    // Both progressions reset and Secret Chambers re-locked
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), []);
    assert.equal(game.progression.isGameCompleted(), false);
    assert.equal(game.isSecretChambersUnlocked(), false);
    assert.deepStrictEqual(game.secretProgression.getSnapshot(), {
      unlocked: false,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(storage.getItem(SECRET_PROGRESSION_STORAGE_KEY), null);
    assert.equal(game.enterSecretChambers(1), null);
    assert.equal(game.getAccessDeniedReason(), 'secret-locked');

    // Achievements preserved!
    assert.equal(createAchievementManager({ storage }).getUnlockedCount(), 3);

    // No duplicate rAF loops or target/canvas listeners
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetAdd);
    assert.equal(canvas.addCount, baseCanvasAdd);

    // Clean teardown removes every dialog listener
    ctrl.destroy();
    assert.equal(dom.resetGameBtn.listenerCount('click'), 0);
    assert.equal(dom.resetMainBtn.listenerCount('click'), 0);
    assert.equal(dom.resetSecretBtn.listenerCount('click'), 0);
    assert.equal(dom.resetBothBtn.listenerCount('click'), 0);
    assert.equal(dom.cancelStep1Btn.listenerCount('click'), 0);
    assert.equal(dom.confirmFinalBtn.listenerCount('click'), 0);
    assert.equal(dom.backStep2Btn.listenerCount('click'), 0);
    assert.equal(dom.cancelStep2Btn.listenerCount('click'), 0);
    assert.equal(dom.dialogEl.listenerCount('click'), 0);

    game.destroy();
  });
});
