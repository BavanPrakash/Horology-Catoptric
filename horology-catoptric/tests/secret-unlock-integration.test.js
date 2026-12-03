import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SECRET_UNLOCK_NOTIFICATION_TITLE,
  bindAchievementsController,
  initGame,
  resolveLaunchRequest,
} from '../game.js';
import { createAchievementManager } from '../src/achievements.js';
import { createSunSource } from '../src/light.js';
import { createReceiver } from '../src/receivers.js';
import { createReflector } from '../src/reflectors.js';
import {
  PROGRESSION_STORAGE_KEY,
  createProgressionManager,
} from '../src/progression.js';
import {
  SECRET_PROGRESSION_STORAGE_KEY,
  createSecretProgressionManager,
} from '../src/secret-progression.js';
import { getSecretChamberConfig } from '../src/levels/secret-levels.js';
import { ADVENTURES } from '../src/state.js';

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

function createToastDomStub() {
  const kickerEl = { textContent: '' };
  const toastEl = {
    hidden: true,
    querySelector: (selector) => (selector === '.achievement-toast-kicker' ? kickerEl : null),
  };
  return {
    toastEl,
    kickerEl,
    toastBadgeEl: { textContent: '' },
    toastTitleEl: { textContent: '' },
    toastDescEl: { textContent: '' },
  };
}

function clickWorld(target, canvas, scene, wx, wy) {
  const zoom = scene?.watchZoom ?? 1;
  const vx = scene?.viewCx ?? canvas.width / 2;
  const vy = scene?.viewCy ?? canvas.height / 2;
  const sx = vx + (wx - vx) * zoom;
  const sy = vy + (wy - vy) * zoom;
  canvas.dispatch('mousedown', { button: 0, clientX: sx, clientY: sy });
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

function solveActiveMainLevel(target, canvas, game) {
  const id = game.getActiveLevel().id;
  if (id === 1) {
    const [, r2] = game.getActiveLevel().reflectors;
    rotateWorld(target, canvas, game.scene, r2, 'KeyE', 4);
    return;
  }
  if (id === 2) {
    const [r1, r2, r3] = game.getActiveLevel().reflectors;
    rotateWorld(target, canvas, game.scene, r1, 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r2, 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r3, 'KeyQ', 3);
    return;
  }
  if (id === 3) {
    const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
    const [esc] = game.getActiveLevel().escapements;
    rotateWorld(target, canvas, game.scene, r1, 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r2, 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r3, 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r4, 'KeyE', 3);
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
    return;
  }
  if (id === 4) {
    const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
    rotateWorld(target, canvas, game.scene, r1, 'KeyE', 4);
    rotateWorld(target, canvas, game.scene, r2, 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r3, 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r4, 'KeyE', 3);
    return;
  }
  if (id === 5) {
    const [r1, r2, r3, r4, r5] = game.getActiveLevel().reflectors;
    const [esc] = game.getActiveLevel().escapements;
    stepSim(game, 0.7);
    rotateWorld(target, canvas, game.scene, r1, 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r2, 'KeyQ', 2);
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
    stepSim(game, 0.7);
    rotateWorld(target, canvas, game.scene, r3, 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r4, 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r5, 'KeyQ', 1);
    stepSim(game, 1.3);
    pressKey(target, 'KeyQ', 'q');
    pressKey(target, 'KeyQ', 'q');
  }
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
            id: `secret-${chamberId}-r1`,
            x: 460,
            y: 280,
            angle: Math.PI / 6, // +3 CW -> +45 deg bounces down to receiver at (460, 380)
            length: 60,
            thickness: 9,
            reflectivity: 0.96,
          }),
        ],
        receivers: [
          createReceiver({
            id: `secret-${chamberId}-rec1`,
            x: 460,
            y: 380,
            radius: 22,
          }),
        ],
      };
    },
  };
}

describe('Secret Chambers unlock, isolation, notification & access protection integration', () => {
  it('1 & 2. keeps Secret Chambers locked through Levels 1–4 and unlocks upon completing Level 5', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });

    const unlockEvents = [];
    game.onSecretUnlocked((payload) => unlockEvents.push(payload));

    assert.equal(game.isSecretChambersUnlocked(), false);
    assert.equal(game.getSecretUnlockNotification(), null);

    // Solve Levels 1..4 sequentially -> Secret Chambers remains locked
    for (let id = 1; id <= 4; id += 1) {
      solveActiveMainLevel(target, canvas, game);
      assert.equal(game.state.status, 'completed');
      assert.equal(game.isSecretChambersUnlocked(), false);
      assert.equal(game.secretProgression.isUnlocked(), false);
      assert.equal(unlockEvents.length, 0);
      assert.equal(game.getSecretUnlockNotification(), null);
      assert.ok(game.goToNextLevel());
    }

    assert.equal(game.getActiveLevel().id, 5);
    assert.equal(game.isSecretChambersUnlocked(), false);

    // Solve Level 5 -> unlocks Secret Chambers and fires notification once
    solveActiveMainLevel(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isGameCompleted(), true);
    assert.equal(game.isSecretChambersUnlocked(), true);
    assert.equal(game.secretProgression.isUnlocked(), true);
    assert.equal(unlockEvents.length, 1);
    assert.equal(unlockEvents[0].title, 'SECRET CHAMBERS UNLOCKED');
    assert.equal(game.getSecretUnlockNotification()?.title, 'SECRET CHAMBERS UNLOCKED');

    game.destroy();
  });

  it('3 & 4. avoids duplicate unlock notifications on repeat Level 5 completions and persists across recreation', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const progression = createProgressionManager({ storage });
    for (let id = 1; id <= 4; id += 1) progression.completeLevel(id);

    const game = initGame(canvas, { target, storage, levelId: 5, progression });
    const achievements = createAchievementManager({ storage });
    const toast = createToastDomStub();
    const scheduled = [];
    const achCtrl = bindAchievementsController({
      game,
      achievements,
      toastEl: toast.toastEl,
      toastBadgeEl: toast.toastBadgeEl,
      toastTitleEl: toast.toastTitleEl,
      toastDescEl: toast.toastDescEl,
      setTimer: (fn) => {
        scheduled.push(fn);
        return scheduled.length;
      },
      clearTimer: () => {},
    });

    const unlockEvents = [];
    game.onSecretUnlocked((ev) => unlockEvents.push(ev));

    // First Level 5 completion unlocks Secret Chambers and queues toast
    solveActiveMainLevel(target, canvas, game);
    assert.equal(unlockEvents.length, 1);

    // Drain queued achievement + unlock toasts and verify exact notification title appeared once
    const seenTitles = [];
    while (!toast.toastEl.hidden) {
      seenTitles.push(toast.toastTitleEl.textContent);
      const nextTick = scheduled.shift();
      if (!nextTick) break;
      nextTick();
    }
    assert.equal(
      seenTitles.filter((t) => t === SECRET_UNLOCK_NOTIFICATION_TITLE).length,
      1
    );

    // Replay Level 5 and solve again -> must NOT unlock again or emit duplicate notification
    game.resetLevel();
    solveActiveMainLevel(target, canvas, game);
    assert.equal(unlockEvents.length, 1);
    assert.equal(game.secretProgression.unlockBonusAdventure().newlyUnlocked, false);

    while (!toast.toastEl.hidden) {
      assert.notEqual(toast.toastTitleEl.textContent, SECRET_UNLOCK_NOTIFICATION_TITLE);
      const nextTick = scheduled.shift();
      if (!nextTick) break;
      nextTick();
    }

    achCtrl.destroy();
    game.destroy();

    // Recreate game from saved storage -> unlock persists and reload does not emit a new unlock
    const { target: t2, canvas: c2 } = createHarness();
    const reloaded = initGame(c2, { target: t2, storage });
    const reloadUnlockEvents = [];
    reloaded.onSecretUnlocked((ev) => reloadUnlockEvents.push(ev));

    assert.equal(reloaded.isSecretChambersUnlocked(), true);
    assert.equal(reloaded.secretProgression.isUnlocked(), true);
    assert.equal(reloadUnlockEvents.length, 0);
    assert.ok(storage.getItem(SECRET_PROGRESSION_STORAGE_KEY) !== null);
    reloaded.destroy();
  });

  it('5 & 6. rejects locked Secret Chambers and invalid adventures both at runtime and via URL parameters', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();

    // Direct locked initialization falls back safely to Main Adventure Level 1
    const lockedSecretInit = initGame(canvas, {
      target,
      storage,
      adventure: ADVENTURES.SECRET,
      levelId: 1,
    });
    assert.equal(lockedSecretInit.state.adventure, 'main');
    assert.equal(lockedSecretInit.state.currentLevel, 1);
    assert.equal(lockedSecretInit.getActiveLevel().name, 'The First Reflection');
    assert.equal(lockedSecretInit.getAccessDeniedReason(), 'secret-locked');
    assert.equal(lockedSecretInit.enterSecretChambers(1), null);
    assert.equal(lockedSecretInit.loadLevel(1, 'secret'), null);
    assert.equal(lockedSecretInit.state.adventure, 'main');

    // Invalid adventure identifiers are rejected safely
    assert.equal(lockedSecretInit.loadLevel(1, 'void-mode'), null);
    assert.equal(lockedSecretInit.getAccessDeniedReason(), 'invalid-adventure');
    assert.equal(lockedSecretInit.state.adventure, 'main');
    lockedSecretInit.destroy();

    const { target: tBad, canvas: cBad } = createHarness();
    const invalidInit = initGame(cBad, {
      target: tBad,
      storage,
      adventure: 'hacked-mode',
    });
    assert.equal(invalidInit.state.adventure, 'main');
    assert.equal(invalidInit.state.currentLevel, 1);
    assert.equal(invalidInit.getAccessDeniedReason(), 'invalid-adventure');
    invalidInit.destroy();

    // URL parameter bypass attempts while locked are blocked safely back to Main Menu
    const mainProg = createProgressionManager({ storage });
    const secretProg = createSecretProgressionManager({ storage });
    for (const query of [
      '?adventure=secret',
      '?adventure=secret&level=1',
      '?adventure=secret&chamber=5',
      '?mode=secret&chamber=3',
      '?chamber=2',
      '?secret=1',
      '?adventure=invalid',
    ]) {
      const resolved = resolveLaunchRequest(query, {
        progression: mainProg,
        secretProgression: secretProg,
      });
      assert.equal(resolved.adventure, 'main');
      assert.equal(resolved.levelId, 1);
      assert.equal(resolved.accessDenied, true);
      assert.equal(resolved.openMenuFallback, true);
    }

    // Normal Main Adventure URL parameters continue working normally
    assert.deepStrictEqual(
      resolveLaunchRequest('?level=3', { progression: mainProg, secretProgression: secretProg }),
      {
        adventure: 'main',
        levelId: 3,
        hasExplicitLevelParam: true,
        accessDenied: false,
        reason: null,
        openMenuFallback: false,
      }
    );
  });

  it('7, 8 & 9. isolates Main vs Secret completion and prevents Secret Chambers from awarding Main achievements', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const secretProgression = createSecretProgressionManager({ storage });
    secretProgression.unlockBonusAdventure();

    const game = initGame(canvas, {
      target,
      storage,
      secretProgression,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    const achievements = createAchievementManager({ storage });
    const achCtrl = bindAchievementsController({ game, achievements });

    // Step A: Complete Main Level 1 -> updates ONLY Main progression + Main achievements
    solveActiveMainLevel(target, canvas, game);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1]);
    assert.equal(game.progression.getHighestUnlockedLevel(), 2);
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), []);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 1);
    assert.equal(achievements.isUnlocked('first_steps'), true);
    assert.equal(achievements.isUnlocked('spring_master'), false);

    // Step B: Enter Secret Chamber 1 and 2 and complete them -> updates ONLY Secret progression
    const chamber1 = game.enterSecretChambers(1);
    assert.ok(chamber1);
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.state.currentLevel, 1);

    const [s1Mirror] = game.getActiveLevel().reflectors;
    rotateWorld(target, canvas, game.scene, s1Mirror, 'KeyE', 3);
    assert.equal(game.state.status, 'completed');
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1]);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 2);
    // Main progression did not change
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1]);
    assert.equal(game.progression.getHighestUnlockedLevel(), 2);

    // Advance to Secret Chamber 2 and solve -> still does NOT unlock Main Level 2 achievement (spring_master)!
    const chamber2 = game.goToNextLevel();
    assert.ok(chamber2);
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.state.currentLevel, 2);
    const [s2Mirror] = game.getActiveLevel().reflectors;
    rotateWorld(target, canvas, game.scene, s2Mirror, 'KeyE', 3);
    assert.equal(game.state.status, 'completed');
    assert.deepStrictEqual(game.secretProgression.getCompletedChambers(), [1, 2]);
    assert.equal(game.secretProgression.getHighestUnlockedChamber(), 3);
    assert.equal(achievements.isUnlocked('spring_master'), false);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1]);

    // Step C: Fresh achievement store where Main Level 1 has NOT been completed -> solving Secret Chamber 1 awards ZERO Main achievements
    const isolatedStorage = createMemoryStorage();
    const sp2 = createSecretProgressionManager({ storage: isolatedStorage });
    sp2.unlockBonusAdventure();
    const { target: t2, canvas: c2 } = createHarness();
    const secretOnlyGame = initGame(c2, {
      target: t2,
      storage: isolatedStorage,
      adventure: 'secret',
      levelId: 1,
      secretProgression: sp2,
      secretLevelRegistry: createSolvableSecretRegistry(),
    });
    const isolatedAch = createAchievementManager({ storage: isolatedStorage });
    const isolatedCtrl = bindAchievementsController({
      game: secretOnlyGame,
      achievements: isolatedAch,
    });

    const [onlyMirror] = secretOnlyGame.getActiveLevel().reflectors;
    rotateWorld(t2, c2, secretOnlyGame.scene, onlyMirror, 'KeyE', 3);
    assert.equal(secretOnlyGame.state.status, 'completed');
    assert.deepStrictEqual(sp2.getCompletedChambers(), [1]);
    assert.equal(isolatedAch.getUnlockedCount(), 0);
    assert.equal(isolatedStorage.getItem(PROGRESSION_STORAGE_KEY), null);

    isolatedCtrl.destroy();
    secretOnlyGame.destroy();
    achCtrl.destroy();
    game.destroy();
  });

  it('10. preserves all Main Adventure achievement unlocking behavior alongside Secret unlock', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const progression = createProgressionManager({ storage });
    for (let id = 1; id <= 4; id += 1) progression.completeLevel(id);

    const game = initGame(canvas, { target, storage, levelId: 5, progression });
    const achievements = createAchievementManager({ storage });
    const achCtrl = bindAchievementsController({ game, achievements });

    solveActiveMainLevel(target, canvas, game);

    assert.equal(achievements.isUnlocked('horological_legend'), true);
    assert.equal(achievements.isUnlocked('light_bender'), true);
    assert.equal(achievements.isUnlocked('perfect_journey'), true);
    assert.equal(game.isSecretChambersUnlocked(), true);

    achCtrl.destroy();
    game.destroy();
  });
});
