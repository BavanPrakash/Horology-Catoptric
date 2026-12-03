import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RESET_SCOPES,
  bindAudioController,
  bindSecretRelicsController,
  initGame,
} from '../game.js';
import { createAchievementManager } from '../src/achievements.js';
import { createAudioManager } from '../src/audio.js';
import { createLevelManager } from '../src/levels/index.js';
import { getAllSecretChamberConfigs } from '../src/levels/secret-levels.js';
import { createProgressionManager } from '../src/progression.js';
import { createSecretProgressionManager } from '../src/secret-progression.js';
import {
  HIDDEN_ENDING_STORY,
  RELICS_STORAGE_KEY,
  SECRET_RELIC_DEFINITIONS,
  TOTAL_SECRET_RELICS,
  createSecretRelicManager,
} from '../src/secret-relics.js';
import { ADVENTURES } from '../src/state.js';

function createMemoryStorage(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    _store: store,
  };
}

function createHarness() {
  const targetListeners = new Map();
  let targetAddCount = 0;
  let targetRemoveCount = 0;
  const target = {
    addEventListener(type, fn) {
      targetAddCount += 1;
      if (!targetListeners.has(type)) targetListeners.set(type, new Set());
      targetListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      targetRemoveCount += 1;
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
    get removeCount() {
      return targetRemoveCount;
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
    globalAlpha: 1,
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    clip: () => {},
    scale: () => {},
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
        fn({ preventDefault() {}, ...event });
      }
    },
  };

  return { target, canvas };
}

function createMockElement(id = '') {
  const listeners = new Map();
  let addCount = 0;
  let removeCount = 0;
  const classes = new Set();
  const attrs = new Map();
  return {
    id,
    hidden: false,
    disabled: false,
    textContent: '',
    innerHTML: '',
    focused: false,
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (name, force) => {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) classes.add(name);
        else classes.delete(name);
      },
      contains: (name) => classes.has(name),
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.get(name) ?? null;
    },
    focus() {
      this.focused = true;
    },
    addEventListener(type, fn) {
      addCount += 1;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      removeCount += 1;
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) {
        fn({ target: this, preventDefault() {}, ...event });
      }
    },
    get listenerStats() {
      return { addCount, removeCount };
    },
  };
}

function clickWorld(target, canvas, scene, wx, wy) {
  const zoom = scene?.watchZoom ?? 1;
  const vx = scene?.viewCx ?? canvas.width / 2;
  const vy = scene?.viewCy ?? canvas.height / 2;
  canvas.dispatch('mousedown', {
    button: 0,
    clientX: vx + (wx - vx) * zoom,
    clientY: vy + (wy - vy) * zoom,
  });
  target.dispatch('mouseup', { button: 0 });
}

function pressKey(target, code, key = code) {
  target.dispatch('keydown', { code, key, repeat: false });
  target.dispatch('keyup', { code, key });
}

function rotateWorld(target, canvas, scene, reflector, code, steps) {
  clickWorld(target, canvas, scene, reflector.x, reflector.y);
  const key = code === 'KeyE' ? 'e' : 'q';
  for (let i = 0; i < steps; i += 1) {
    pressKey(target, code, key);
  }
}

function stepSim(game, totalSeconds, step = 1 / 60) {
  const count = Math.round(totalSeconds / step);
  for (let i = 0; i < count; i += 1) {
    game.update(step);
    game.render(i * step);
  }
}

function solveActiveChamber(target, canvas, game) {
  const level = game.getActiveLevel();
  const r = level.reflectors;
  assert.equal(level.adventure, ADVENTURES.SECRET);
  if (level.id === 1) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 3);
  } else if (level.id === 2) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 3);
  } else if (level.id === 3) {
    const [esc] = level.escapements;
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyE', 3);
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
  } else if (level.id === 4) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyQ', 4);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 4);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyQ', 3);
  } else if (level.id === 5) {
    const [esc] = level.escapements;
    stepSim(game, 0.7);
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 2);
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
    stepSim(game, 0.7);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[4], 'KeyE', 1);
    stepSim(game, 1.4);
    pressKey(target, 'KeyE', 'e');
    pressKey(target, 'KeyE', 'e');
  }
  return game.state.status;
}

describe('Hidden Lore & Collectible Relics System (Secret Chambers)', () => {
  it('1-3. defines 5 unique relics exclusive to Secret Chambers and leaves Main Levels 1-5 relic-free', () => {
    const secretChambers = getAllSecretChamberConfigs();
    assert.equal(secretChambers.length, TOTAL_SECRET_RELICS);
    assert.equal(SECRET_RELIC_DEFINITIONS.length, 5);

    const expectedNames = new Map([
      [1, 'Heart of the Ancients'],
      [2, 'Shattered Moon Crystal'],
      [3, "Oracle's Lost Eye"],
      [4, 'Voidbound Sigil'],
      [5, 'Eternal Flame'],
    ]);
    const seenIds = new Set();

    for (const chamber of secretChambers) {
      assert.ok(chamber.relic, `Chamber ${chamber.id} should define a hidden relic`);
      assert.equal(chamber.relic.chamberId, chamber.id);
      assert.equal(chamber.relic.name, expectedNames.get(chamber.id));
      assert.equal(seenIds.has(chamber.relic.id), false);
      seenIds.add(chamber.relic.id);

      const distFromCenter = Math.hypot(
        chamber.relic.x - chamber.chamber.cx,
        chamber.relic.y - chamber.chamber.cy
      );
      assert.ok(
        distFromCenter < chamber.chamber.innerRadius - 30,
        `Relic ${chamber.relic.id} should sit cleanly inside playable chamber`
      );
    }

    const levelManager = createLevelManager();
    for (const id of levelManager.getSupportedLevelIds()) {
      const mainLevel = levelManager.loadLevel(id);
      assert.equal(mainLevel.relic, undefined, `Main level ${id} must not contain a relic`);
    }
  });

  it('4-7 & 11. hides undiscovered lore, prevents duplicates, persists via localStorage, and survives corrupted storage', () => {
    const storage = createMemoryStorage();
    const mgr = createSecretRelicManager({ storage });

    assert.deepStrictEqual(mgr.getProgress(), {
      collectedCount: 0,
      totalCount: 5,
      ratioText: '0/5',
      allCollected: false,
    });
    assert.equal(mgr.getRelicById('heart-of-the-ancients').collected, false);
    assert.equal(mgr.getRelicById('heart-of-the-ancients').lore, null);
    assert.equal(mgr.getHiddenEndingLore(), null);

    const first = mgr.collectRelic('heart-of-the-ancients');
    assert.equal(first.collected, true);
    assert.equal(first.newlyCollected, true);
    assert.equal(first.progress.collectedCount, 1);
    assert.ok(typeof first.relic.lore === 'string' && first.relic.lore.length > 20);
    assert.equal(mgr.getRelicById('heart-of-the-ancients').collected, true);
    assert.equal(mgr.getRelicById('shattered-moon-crystal').lore, null);

    // Collecting same relic twice must NOT duplicate count or overwrite order
    const duplicate = mgr.collectRelic('heart-of-the-ancients');
    assert.equal(duplicate.collected, true);
    assert.equal(duplicate.newlyCollected, false);
    assert.equal(mgr.getProgress().collectedCount, 1);

    // Unknown relic ID fails cleanly
    assert.equal(mgr.collectRelic('nonexistent-relic').collected, false);

    // Persists and restores in recreated manager
    const restored = createSecretRelicManager({ storage });
    assert.equal(restored.isRelicCollected('heart-of-the-ancients'), true);
    assert.equal(restored.getProgress().collectedCount, 1);
    assert.equal(restored.isHiddenEndingUnlocked(), false);

    // Handles malformed & invalid saved data gracefully without crashing
    const badStorage = createMemoryStorage({
      [RELICS_STORAGE_KEY]: '{invalid-json',
    });
    const safeFromMalformed = createSecretRelicManager({ storage: badStorage });
    assert.equal(safeFromMalformed.getProgress().collectedCount, 0);

    const tamperedStorage = createMemoryStorage({
      [RELICS_STORAGE_KEY]: JSON.stringify({
        collectedIds: ['fake', 'heart-of-the-ancients', 'heart-of-the-ancients', 42],
        hiddenEndingUnlocked: true,
      }),
    });
    const safeFromTampered = createSecretRelicManager({ storage: tamperedStorage });
    assert.equal(safeFromTampered.getProgress().collectedCount, 1);
    assert.equal(
      safeFromTampered.isHiddenEndingUnlocked(),
      false,
      'Hidden ending cannot be spoofed when fewer than 5 valid relics are collected'
    );
  });

  it('2, 8, 9, 10 & 12. collects relics in live Secret Chambers gameplay without action cost, isolation breach, or reset loss', () => {
    const storage = createMemoryStorage();
    const progression = createProgressionManager({ storage });
    const secretProgression = createSecretProgressionManager({ storage });
    const secretRelics = createSecretRelicManager({ storage });
    const achievements = createAchievementManager({ storage });
    for (let i = 1; i <= 5; i += 1) progression.completeLevel(i);
    secretProgression.unlockBonusAdventure();

    const harness = createHarness();
    const game = initGame(harness.canvas, {
      target: harness.target,
      storage,
      progression,
      secretProgression,
      secretRelics,
      adventure: ADVENTURES.MAIN,
      levelId: 1,
    });

    const audio = createAudioManager({ storage });
    const playedSfx = [];
    const origPlaySfx = audio.playSfx.bind(audio);
    audio.playSfx = (name) => {
      playedSfx.push(name);
      return origPlaySfx(name);
    };
    const audioCtrl = bindAudioController({
      game,
      audio,
      target: harness.target,
      doc: null,
    });

    // Main Adventure has no active relic and clicking Secret relic coordinates does nothing
    assert.equal(game.getActiveRelic(), null);
    assert.equal(game.collectRelicAt(334, 328).collected, false);
    assert.equal(secretRelics.getProgress().collectedCount, 0);

    // Enter Secret Chamber 1 and click directly on Heart of the Ancients via mouse event
    game.enterSecretChambers(1);
    const chamber1Relic = game.getActiveRelic();
    assert.equal(chamber1Relic.id, 'heart-of-the-ancients');

    const collectedEvents = [];
    const endingEvents = [];
    const unsubRelic = game.onRelicCollected((ev) => collectedEvents.push(ev));
    const unsubEnding = game.onHiddenEndingUnlocked((ev) => endingEvents.push(ev));

    const zoom = game.scene.watchZoom ?? 1;
    const canvasClickX = game.scene.viewCx + (chamber1Relic.x - game.scene.viewCx) * zoom;
    const canvasClickY = game.scene.viewCy + (chamber1Relic.y - game.scene.viewCy) * zoom;
    const actionsBeforeClick = game.state.actions;

    harness.canvas.dispatch('mousedown', {
      button: 0,
      clientX: canvasClickX,
      clientY: canvasClickY,
    });

    assert.equal(secretRelics.isRelicCollected('heart-of-the-ancients'), true);
    assert.equal(game.state.actions, actionsBeforeClick, 'Collecting a relic must not cost an action');
    assert.equal(collectedEvents.length, 1);
    assert.equal(endingEvents.length, 0);
    assert.ok(playedSfx.includes('relic'));

    // Repeating click on the already-collected relic does not re-trigger collection
    harness.canvas.dispatch('mousedown', {
      button: 0,
      clientX: canvasClickX,
      clientY: canvasClickY,
    });
    assert.equal(collectedEvents.length, 1);
    assert.equal(secretRelics.getProgress().collectedCount, 1);

    // Restarting individual Secret Chamber must NOT delete collected relics
    game.resetLevel();
    assert.equal(secretRelics.isRelicCollected('heart-of-the-ancients'), true);
    assert.equal(secretRelics.getProgress().collectedCount, 1);

    // Relics are NOT mandatory to solve a chamber (Chamber 2 solved with 0/1 local relic collected)
    assert.equal(solveActiveChamber(harness.target, harness.canvas, game), 'completed');
    assert.equal(game.secretProgression.isChamberCompleted(1), true);
    game.enterSecretChambers(2);
    assert.equal(secretRelics.isRelicCollected('shattered-moon-crystal'), false);
    assert.equal(solveActiveChamber(harness.target, harness.canvas, game), 'completed');
    assert.equal(
      game.secretProgression.isChamberCompleted(2),
      true,
      'Chamber 2 completes normally without collecting its hidden relic'
    );

    // Solve Chapters 3-5 while unlocking Main achievements stays completely isolated
    const achSnapshotBefore = achievements.getSnapshot();
    achievements.syncFromProgression(progression.getSnapshot());
    const achCountAfterSync = achievements.getSnapshot().unlockedCount;

    // Collect remaining 4 relics across chambers 2..5
    game.collectRelicById('shattered-moon-crystal');
    game.enterSecretChambers(3);
    game.collectRelicById('oracles-lost-eye');
    assert.equal(solveActiveChamber(harness.target, harness.canvas, game), 'completed');

    game.enterSecretChambers(4);
    game.collectRelicById('voidbound-sigil');
    assert.equal(solveActiveChamber(harness.target, harness.canvas, game), 'completed');

    game.enterSecretChambers(5);
    const fifthCollect = game.collectRelicById('eternal-flame');
    assert.equal(fifthCollect.collected, true);
    assert.equal(fifthCollect.newlyCollected, true);
    assert.equal(fifthCollect.hiddenEndingNewlyUnlocked, true);
    assert.equal(endingEvents.length, 1);
    assert.ok(playedSfx.includes('hiddenEnding'));

    // Normal Chamber 5 completion ("SECRET CHAMBERS COMPLETED") remains intact and not replaced
    assert.equal(solveActiveChamber(harness.target, harness.canvas, game), 'completed');
    const finalUiState = game.getNextLevelUiState();
    assert.equal(finalUiState.visible, true);
    assert.equal(finalUiState.showNextButton, false);
    assert.equal(finalUiState.showGameCompleted, true);
    assert.equal(finalUiState.gameCompletedText, 'SECRET CHAMBERS COMPLETED');

    // Main Adventure RESET & Secret Chambers RESET both preserve relic collection
    game.resetGame({ confirmed: true, scope: RESET_SCOPES.MAIN });
    assert.equal(secretRelics.getProgress().collectedCount, 5);
    assert.equal(secretRelics.isHiddenEndingUnlocked(), true);
    game.resetGame({ confirmed: true, scope: RESET_SCOPES.SECRET });
    assert.equal(secretRelics.getProgress().collectedCount, 5);
    assert.equal(secretRelics.isHiddenEndingUnlocked(), true);
    assert.equal(achievements.getSnapshot().unlockedCount, achCountAfterSync);
    assert.equal(achSnapshotBefore.totalCount, 8);

    unsubRelic();
    unsubEnding();
    audioCtrl.destroy();
    game.destroy();
  });

  it('6, 10, 11, 13 & 14. integrates Relic Collection UI, masked/revealed lore, toasts, Final Hidden Ending, and clean listener disposal', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    const css = fs.readFileSync(path.resolve('style.css'), 'utf8');

    for (const id of [
      'btn-open-relics',
      'btn-secret-relics',
      'relics-overlay',
      'relics-progress-summary',
      'relics-list',
      'btn-relics-back',
      'btn-view-hidden-ending',
      'hidden-ending-overlay',
      'hidden-ending-title',
      'hidden-ending-story',
      'hidden-ending-fragments',
      'btn-hidden-ending-close',
      'btn-hidden-ending-main',
    ]) {
      assert.ok(html.includes(id), `index.html missing #${id}`);
    }
    assert.ok(css.includes('.relic-card.is-collected'), 'style.css missing relic card styles');

    const storage = createMemoryStorage();
    const progression = createProgressionManager({ storage });
    const secretProgression = createSecretProgressionManager({ storage });
    const secretRelics = createSecretRelicManager({ storage });
    for (let i = 1; i <= 5; i += 1) progression.completeLevel(i);
    secretProgression.unlockBonusAdventure();

    const harness = createHarness();
    const game = initGame(harness.canvas, {
      target: harness.target,
      storage,
      progression,
      secretProgression,
      secretRelics,
      adventure: ADVENTURES.SECRET,
      levelId: 1,
    });

    const mainMenuOverlayEl = createMockElement('main-menu-overlay');
    const secretMenuOverlayEl = createMockElement('secret-menu-overlay');
    secretMenuOverlayEl.hidden = true;
    const relicsOverlayEl = createMockElement('relics-overlay');
    relicsOverlayEl.hidden = true;
    const openMainRelicsBtn = createMockElement('btn-open-relics');
    const openSecretRelicsBtn = createMockElement('btn-secret-relics');
    const backFromRelicsBtn = createMockElement('btn-relics-back');
    const viewHiddenEndingBtn = createMockElement('btn-view-hidden-ending');
    const summaryEl = createMockElement('relics-progress-summary');
    const listEl = createMockElement('relics-list');
    const hiddenEndingOverlayEl = createMockElement('hidden-ending-overlay');
    hiddenEndingOverlayEl.hidden = true;
    const hiddenEndingTitleEl = createMockElement('hidden-ending-title');
    const hiddenEndingSubtitleEl = createMockElement('hidden-ending-subtitle');
    const hiddenEndingStoryEl = createMockElement('hidden-ending-story');
    const hiddenEndingFragmentsEl = createMockElement('hidden-ending-fragments');
    const closeHiddenEndingBtn = createMockElement('btn-hidden-ending-close');
    const hiddenEndingMainBtn = createMockElement('btn-hidden-ending-main');
    const toastEl = createMockElement('achievement-toast');
    toastEl.hidden = true;
    const toastKickerEl = createMockElement('kicker');
    toastEl.querySelector = () => toastKickerEl;
    const toastBadgeEl = createMockElement('achievement-toast-badge');
    const toastTitleEl = createMockElement('achievement-toast-title');
    const toastDescEl = createMockElement('achievement-toast-desc');

    const timers = [];
    let clearedCount = 0;
    const controller = bindSecretRelicsController({
      game,
      mainMenuOverlayEl,
      secretMenuOverlayEl,
      relicsOverlayEl,
      openMainRelicsBtn,
      openSecretRelicsBtn,
      backFromRelicsBtn,
      viewHiddenEndingBtn,
      summaryEl,
      listEl,
      hiddenEndingOverlayEl,
      hiddenEndingTitleEl,
      hiddenEndingSubtitleEl,
      hiddenEndingStoryEl,
      hiddenEndingFragmentsEl,
      closeHiddenEndingBtn,
      hiddenEndingMainBtn,
      toastEl,
      toastBadgeEl,
      toastTitleEl,
      toastDescEl,
      setTimer: (fn) => {
        const handle = { fn };
        timers.push(handle);
        return handle;
      },
      clearTimer: () => {
        clearedCount += 1;
      },
    });

    // Initially 0/5: lore must be hidden and Hidden Ending button disabled
    assert.equal(openMainRelicsBtn.textContent, 'Relic Collection (0/5)');
    assert.equal(openSecretRelicsBtn.textContent, 'Relics (0/5)');
    assert.equal(viewHiddenEndingBtn.disabled, true);
    assert.equal(hiddenEndingStoryEl.textContent, '');
    assert.equal(
      listEl.innerHTML.includes(SECRET_RELIC_DEFINITIONS[0].lore),
      false,
      'Uncollected relic lore must never be exposed in UI'
    );
    assert.equal(controller.openHiddenEnding(), false, 'Cannot open Hidden Ending before 5/5');

    // Open Relic Collection from Main Menu and Secret Menu cleanly
    openMainRelicsBtn.dispatch('click');
    assert.equal(relicsOverlayEl.hidden, false);
    assert.equal(mainMenuOverlayEl.hidden, true);
    backFromRelicsBtn.dispatch('click');
    assert.equal(relicsOverlayEl.hidden, true);
    assert.equal(mainMenuOverlayEl.hidden, false);

    // Collect relic #1 -> Toast displays RELIC DISCOVERED + lore unlocked in card + 1/5
    game.collectRelicById('heart-of-the-ancients');
    assert.equal(openMainRelicsBtn.textContent, 'Relic Collection (1/5)');
    assert.equal(toastEl.hidden, false);
    assert.equal(toastTitleEl.textContent, 'RELIC DISCOVERED: Heart of the Ancients');
    assert.equal(listEl.innerHTML.includes(SECRET_RELIC_DEFINITIONS[0].lore), true);
    assert.equal(listEl.innerHTML.includes(SECRET_RELIC_DEFINITIONS[1].lore), false);
    assert.equal(viewHiddenEndingBtn.disabled, true);

    // Collect remaining 4 relics -> 5/5 -> unlocks Final Hidden Ending!
    game.enterSecretChambers(2);
    game.collectRelicById('shattered-moon-crystal');
    game.enterSecretChambers(3);
    game.collectRelicById('oracles-lost-eye');
    game.enterSecretChambers(4);
    game.collectRelicById('voidbound-sigil');
    game.enterSecretChambers(5);
    game.collectRelicById('eternal-flame');

    assert.equal(openMainRelicsBtn.textContent, 'Relic Collection (5/5)');
    assert.equal(summaryEl.textContent, '5 / 5 Relics Discovered');
    assert.equal(viewHiddenEndingBtn.disabled, false);
    assert.equal(hiddenEndingOverlayEl.hidden, false);
    assert.equal(hiddenEndingTitleEl.textContent, HIDDEN_ENDING_STORY.title);
    assert.equal(hiddenEndingStoryEl.textContent, HIDDEN_ENDING_STORY.story);

    // Close Hidden Ending and re-open via Relic Collection screen
    closeHiddenEndingBtn.dispatch('click');
    assert.equal(hiddenEndingOverlayEl.hidden, true);

    openSecretRelicsBtn.dispatch('click');
    assert.equal(relicsOverlayEl.hidden, false);
    viewHiddenEndingBtn.dispatch('click');
    assert.equal(hiddenEndingOverlayEl.hidden, false);
    assert.equal(relicsOverlayEl.hidden, true);

    // Verify all listeners and timers clean up cleanly on destroy
    controller.destroy();
    assert.ok(timers.length >= 1);
    assert.equal(clearedCount, 1);
    for (const el of [
      openMainRelicsBtn,
      openSecretRelicsBtn,
      backFromRelicsBtn,
      viewHiddenEndingBtn,
      closeHiddenEndingBtn,
      hiddenEndingMainBtn,
      relicsOverlayEl,
      hiddenEndingOverlayEl,
    ]) {
      assert.equal(
        el.listenerStats.addCount,
        el.listenerStats.removeCount,
        `Listener leak on #${el.id}`
      );
    }

    game.destroy();
  });
});
