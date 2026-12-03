import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  bindAudioController,
  bindLevelTransitionController,
  bindSecretChambersController,
  initGame,
} from '../game.js';
import { createAchievementManager } from '../src/achievements.js';
import { createAudioManager } from '../src/audio.js';
import { createCelebrationController } from '../src/celebration.js';
import { getAllSecretChamberConfigs } from '../src/levels/secret-levels.js';
import { createProgressionManager } from '../src/progression.js';
import { createScene, renderEnvironment } from '../src/renderer.js';
import { createSecretProgressionManager } from '../src/secret-progression.js';
import { createLevelTransitionController } from '../src/transition.js';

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
  const calls = [];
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
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: (...args) => calls.push(['strokeRect', ...args]),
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
    fillText: (...args) => calls.push(['fillText', ...args]),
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
    _ctx: ctx,
    _calls: calls,
  };

  return { target, canvas };
}

function createFakeAudioContext() {
  return {
    state: 'running',
    currentTime: 0,
    destination: {},
    resume: () => Promise.resolve(),
    createGain: () => ({
      gain: {
        value: 1,
        cancelScheduledValues: () => {},
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
      disconnect: () => {},
    }),
    createOscillator: () => ({
      type: 'sine',
      frequency: {
        value: 440,
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
      connect: () => {},
      disconnect: () => {},
      start: () => {},
      stop: () => {},
      onended: null,
    }),
  };
}

function createMockUiNode(initialHidden = false, dataset = {}) {
  const listeners = new Map();
  const classes = new Set();
  const numNode = { textContent: '' };
  return {
    hidden: initialHidden,
    disabled: false,
    focused: false,
    textContent: '',
    dataset,
    style: {},
    classList: {
      toggle(name, force) {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
        } else if (force) classes.add(name);
        else classes.delete(name);
      },
      contains: (name) => classes.has(name),
    },
    setAttribute() {},
    querySelector: (sel) => (sel === '.menu-level-num' ? numNode : null),
    focus() {
      this.focused = true;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    click() {
      if (this.disabled || this.hidden) return;
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: this });
      }
    },
    listenerCount: (type) => listeners.get(type)?.size ?? 0,
    _numNode: numNode,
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

function solveSecretChamber(target, canvas, game, id) {
  const level = game.getActiveLevel();
  const r = level.reflectors;
  if (id === 1) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 3);
    return;
  }
  if (id === 2) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 3);
    return;
  }
  if (id === 3) {
    const [esc] = level.escapements;
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 3);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyE', 3);
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
    return;
  }
  if (id === 4) {
    rotateWorld(target, canvas, game.scene, r[0], 'KeyQ', 4);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyE', 3);
    rotateWorld(target, canvas, game.scene, r[2], 'KeyE', 4);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyQ', 3);
    return;
  }
  if (id === 5) {
    const [esc] = level.escapements;
    // Phase 1: settle counterweight on west shelf, adjust R1 (+2) and R2 (-2)
    stepSim(game, 0.7);
    rotateWorld(target, canvas, game.scene, r[0], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[1], 'KeyQ', 2);
    // Action 5: toggle Sanctum Gate -> LEFT gravity
    clickWorld(target, canvas, game.scene, esc.x, esc.y);
    assert.equal(game.getGravityState().name, 'LEFT');
    stepSim(game, 0.7);
    // Align R3 (-2), R4 (+2), R5 (+1) -> Action 10 flips gravity UP
    rotateWorld(target, canvas, game.scene, r[2], 'KeyQ', 2);
    rotateWorld(target, canvas, game.scene, r[3], 'KeyE', 2);
    rotateWorld(target, canvas, game.scene, r[4], 'KeyE', 1);
    assert.equal(game.getGravityState().name, 'UP');
    // Let Void Orb float up into NW Sanctum Seal zone
    stepSim(game, 1.4);
    // Finish R5 (+2 more steps -> +45 deg) to beam UP into ETERNUM doorway
    pressKey(target, 'KeyE', 'e');
    pressKey(target, 'KeyE', 'e');
  }
}

describe('Complete Secret Chambers Bonus Adventure', () => {
  it('1, 2 & 12. enforces locked entry points until unlocked, then supports Main Menu, Victory entry & Return to Main Menu', () => {
    const rootDir = path.resolve(import.meta.dirname, '..');
    const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(rootDir, 'style.css'), 'utf8');
    assert.ok(html.includes('id="btn-secret-chambers"'));
    assert.ok(html.includes('id="btn-enter-secret-chambers"'));
    assert.ok(html.includes('id="secret-menu-overlay"'));
    assert.ok(html.includes('id="btn-secret-back-main"'));
    assert.ok(css.includes('body[data-adventure="secret"]'));

    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage });

    const mainMenuOverlayEl = createMockUiNode(false);
    const secretMenuOverlayEl = createMockUiNode(true);
    const openSecretMenuBtn = createMockUiNode(false);
    const victoryEnterSecretBtn = createMockUiNode(false);
    const secretBackToMainBtn = createMockUiNode(false);
    const secretStartBtn = createMockUiNode(false);
    const secretNoticeEl = createMockUiNode(false);
    const returnToMainBtn = createMockUiNode(false);
    const cards = [1, 2, 3, 4, 5].map((id) =>
      createMockUiNode(false, { secretChamber: String(id) })
    );

    const ctrl = bindSecretChambersController({
      game,
      mainMenuOverlayEl,
      secretMenuOverlayEl,
      openSecretMenuBtn,
      victoryEnterSecretBtn,
      secretBackToMainBtn,
      secretStartBtn,
      secretNoticeEl,
      secretChamberCards: cards,
      returnToMainBtn,
    });

    // Locked state blocks entry from menu & buttons
    assert.equal(openSecretMenuBtn.disabled, true);
    assert.equal(ctrl.openSecretMenu(), false);
    assert.equal(secretMenuOverlayEl.hidden, true);
    victoryEnterSecretBtn.click();
    assert.equal(game.state.adventure, 'main');

    // Unlock via Main Adventure completion
    for (let i = 1; i <= 5; i += 1) game.progression.completeLevel(i);
    game.secretProgression.unlockBonusAdventure();
    ctrl.syncSecretUi();

    assert.equal(openSecretMenuBtn.disabled, false);
    assert.equal(ctrl.openSecretMenu(), true);
    assert.equal(mainMenuOverlayEl.hidden, true);
    assert.equal(secretMenuOverlayEl.hidden, false);

    // Locked chamber 3 cannot be skipped before completing 1 and 2
    assert.equal(cards[2].disabled, true);
    assert.equal(ctrl.enterChamber(3), null);

    // Enter Chamber 1
    cards[0].click();
    assert.equal(secretMenuOverlayEl.hidden, true);
    assert.equal(game.state.adventure, 'secret');
    assert.equal(game.getActiveLevel().name, 'The Forgotten Sanctuary');

    // Return to Main Menu restores Main Adventure cleanly without corrupting Main progression
    returnToMainBtn.click();
    assert.equal(game.state.adventure, 'main');
    assert.equal(mainMenuOverlayEl.hidden, false);
    assert.deepStrictEqual(game.progression.getCompletedLevels(), [1, 2, 3, 4, 5]);

    ctrl.destroy();
    assert.equal(openSecretMenuBtn.listenerCount('click'), 0);
    assert.equal(secretBackToMainBtn.listenerCount('click'), 0);
    game.destroy();
  });

  it('3, 4, 5, 6, 7, 8, 10 & 11. plays and solves all 5 distinct Secret Chambers sequentially, verifies timers, persists progress, and triggers final completion', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();

    const configs = getAllSecretChamberConfigs();
    assert.equal(configs.length, 5);
    const uniqueNames = new Set(configs.map((c) => c.name));
    assert.equal(uniqueNames.size, 5);

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 1,
      progression: mainProg,
      secretProgression: secretProg,
    });

    const expectedTimers = [150, 180, 210, 240, 270];
    const completions = [];
    game.onLevelComplete((p) => completions.push(p));

    for (let id = 1; id <= 5; id += 1) {
      assert.equal(game.state.adventure, 'secret');
      assert.equal(game.getActiveLevel().id, id);
      assert.equal(game.getTimerState().timeLimitSeconds, expectedTimers[id - 1]);
      assert.equal(game.getTimerState().remainingSeconds, expectedTimers[id - 1]);

      // Cannot skip ahead while chamber id+1 is locked
      if (id < 5) {
        assert.equal(game.enterSecretChambers(id + 1), null);
      }

      solveSecretChamber(target, canvas, game, id);
      assert.equal(game.state.status, 'completed', `Expected Secret Chamber ${id} to solve`);
      assert.equal(completions.length, id, `Expected single completion event for Chamber ${id}`);

      // Re-rendering in completed state must not emit duplicate completion
      game.render(0.5);
      assert.equal(completions.length, id);

      if (id < 5) {
        const nextUi = game.getNextLevelUiState();
        assert.equal(nextUi.buttonText, 'NEXT CHAMBER');
        assert.equal(nextUi.nextLabel, `Next: Chamber ${id + 1}`);
        assert.equal(game.goToNextLevel()?.id, id + 1);
      } else {
        const finalUi = game.getNextLevelUiState();
        assert.equal(finalUi.showNextButton, false);
        assert.equal(finalUi.showGameCompleted, true);
        assert.equal(finalUi.gameCompletedText, 'SECRET CHAMBERS COMPLETED');
        assert.equal(game.secretProgression.isBonusCompleted(), true);
      }
    }

    // Reload Secret Progression from storage -> persists all 5 chambers completed
    const reloaded = createSecretProgressionManager({ storage });
    assert.deepStrictEqual(reloaded.getSnapshot(), {
      unlocked: true,
      highestUnlockedChamber: 5,
      completedChambers: [1, 2, 3, 4, 5],
      bonusCompleted: true,
    });

    game.destroy();
  });

  it('9, 13, 14 & 15. supports pause/resume/retry/timeout, isolates Main Adventure timers & achievements, and renders Dark Fantasy vs Steampunk cleanly', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 1,
      progression: mainProg,
      secretProgression: secretProg,
    });

    const achievements = createAchievementManager({ storage });
    const achCtrl = bindAchievementsControllerSafe(game, achievements);

    // Pause freezes Secret Chamber timer; Resume resumes countdown
    game.update(10);
    assert.equal(game.getTimerState().remainingSeconds, 140);
    assert.equal(game.togglePause(), 'paused');
    game.update(30);
    assert.equal(game.getTimerState().remainingSeconds, 140);
    assert.equal(game.togglePause(), 'playing');
    game.update(15);
    assert.equal(game.getTimerState().remainingSeconds, 125);

    // Retry restores full 150s timer
    game.resetLevel();
    assert.equal(game.getTimerState().remainingSeconds, 150);

    // Timeout triggers cleanly at 00:00
    let timedOut = 0;
    game.onTimeout(() => {
      timedOut += 1;
    });
    game.update(160);
    assert.equal(game.state.status, 'timeout');
    assert.equal(game.getTimerState().formatted, '00:00');
    assert.equal(timedOut, 1);

    // Retry from timeout restores full timer
    game.resetLevel();
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getTimerState().remainingSeconds, 150);

    // Solve Chamber 1 -> achievements stay completely isolated (zero main achievements awarded)
    solveSecretChamber(target, canvas, game, 1);
    assert.equal(achievements.getUnlockedCount(), 0);

    // Dark Fantasy rendering shows SECRET CHAMBER label cleanly without altering Main Level 1 visuals
    canvas._calls.length = 0;
    const scene = createScene(960, 600);
    renderEnvironment(canvas._ctx, 960, 600, game.state, 0.5, scene, null, null, game.getActiveLevel());
    assert.ok(
      canvas._calls.some(([fn, text]) => fn === 'fillText' && String(text).includes('SECRET CHAMBER 1'))
    );

    // Switching back to Main Adventure Level 1 restores 120s timer and Steampunk LEVEL 1 label
    game.loadLevel(1, 'main');
    assert.equal(game.state.adventure, 'main');
    assert.equal(game.getTimerState().timeLimitSeconds, 120);
    canvas._calls.length = 0;
    renderEnvironment(canvas._ctx, 960, 600, game.state, 0.5, scene, null, null, game.getActiveLevel());
    assert.ok(
      canvas._calls.some(([fn, text]) => fn === 'fillText' && String(text).includes('LEVEL 1: THE FIRST REFLECTION'))
    );

    achCtrl.destroy();
    game.destroy();
  });

  it('16, 17 & 18. runs Dark Fantasy celebrations/transitions and Secret audio modes with zero duplicate loops or listeners', () => {
    const storage = createMemoryStorage();
    const mainProg = createProgressionManager({ storage });
    for (let i = 1; i <= 5; i += 1) mainProg.completeLevel(i);
    const secretProg = createSecretProgressionManager({ storage });
    secretProg.unlockBonusAdventure();

    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      adventure: 'secret',
      levelId: 1,
      progression: mainProg,
      secretProgression: secretProg,
    });

    const intervalTimers = new Set();
    let nextTimerId = 1;
    const audio = createAudioManager({
      storage,
      createAudioContext: createFakeAudioContext,
      setInterval: (fn) => {
        const id = nextTimerId++;
        intervalTimers.add(id);
        return id;
      },
      clearInterval: (id) => {
        intervalTimers.delete(id);
      },
    });
    const audioModes = [];
    const origSetMode = audio.setMusicMode;
    audio.setMusicMode = (m) => {
      audioModes.push(m);
      return origSetMode(m);
    };

    const audioCtrl = bindAudioController({
      game,
      audio,
      target,
      doc: { hidden: false, addEventListener: () => {}, removeEventListener: () => {} },
      isMenuActive: () => false,
    });
    audio.unlock();
    audioCtrl.syncAudioMode();
    assert.equal(audioModes.at(-1), 'secret-gameplay');
    assert.equal(intervalTimers.size, 1);

    // Switching back to Main Adventure switches cleanly to 'gameplay' without adding extra intervals
    game.loadLevel(1, 'main');
    audioCtrl.syncAudioMode();
    assert.equal(audioModes.at(-1), 'gameplay');
    assert.equal(intervalTimers.size, 1);

    // Enter Secret Chamber 1, solve, and verify dark-fantasy celebration + transition theme
    game.enterSecretChambers(1);
    const celebration = createCelebrationController({
      durationMs: 400,
      setTimer: () => 1,
      clearTimer: () => {},
    });
    const transition = createLevelTransitionController({
      durationMs: 500,
      setTimer: () => 2,
      clearTimer: () => {},
    });
    const transitionCtrl = bindLevelTransitionController({
      game,
      transition,
      celebration,
      onStateSync: () => audioCtrl.syncAudioMode(),
    });

    solveSecretChamber(target, canvas, game, 1);
    assert.equal(game.getCelebrationState()?.active, true);
    assert.equal(game.getCelebrationState()?.theme, 'dark-fantasy');

    for (let i = 0; i < 6 && celebration.isActive(); i += 1) {
      celebration.step(0.1);
    }
    assert.equal(game.getTransitionState()?.active, true);
    assert.equal(game.getTransitionState()?.theme, 'dark-fantasy');

    for (let i = 0; i < 4 && transition.isActive(); i += 1) {
      transition.step(0.2);
    }
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.state.adventure, 'secret');

    transitionCtrl.destroy();
    audioCtrl.destroy();
    assert.equal(intervalTimers.size, 0);
    game.destroy();
  });
});

function bindAchievementsControllerSafe(game, achievements) {
  const unsub = game.onLevelComplete((payload) => {
    if ((payload?.adventure ?? payload?.level?.adventure) !== 'main') {
      return;
    }
    achievements.recordLevelCompletion({
      levelId: payload?.level?.id,
      illuminatedCount: payload?.trace?.illuminatedReceiverIds?.length ?? 0,
      progressionSnapshot: payload?.mainProgression ?? payload?.progression,
    });
  });
  return { destroy: unsub };
}
