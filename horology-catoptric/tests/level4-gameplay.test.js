import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { updateMainspringHazards } from '../src/hazards/mainspring.js';
import { createLevelManager } from '../src/levels/index.js';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevel3Config } from '../src/levels/level3.js';
import { createLevel4Config } from '../src/levels/level4.js';
import { PROGRESSION_STORAGE_KEY, createProgressionManager } from '../src/progression.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

function createUnlockedProgression(uptoLevel = 4, storage = null) {
  const progression = createProgressionManager({ storage });
  for (let i = 1; i < uptoLevel; i += 1) {
    progression.completeLevel(i);
  }
  return progression;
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
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: (...args) => calls.push(['strokeRect', ...args]),
    beginPath: () => calls.push(['beginPath']),
    closePath: () => calls.push(['closePath']),
    moveTo: (...args) => calls.push(['moveTo', ...args]),
    lineTo: (...args) => calls.push(['lineTo', ...args]),
    quadraticCurveTo: (...args) => calls.push(['quadraticCurveTo', ...args]),
    arc: (...args) => calls.push(['arc', ...args]),
    stroke: () => calls.push(['stroke']),
    fill: () => calls.push(['fill']),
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
  };

  return { target, canvas, calls };
}

function clickCanvas(target, canvas, x, y) {
  canvas.dispatch('mousedown', { button: 0, clientX: x, clientY: y });
  target.dispatch('mouseup', { button: 0 });
}

function pressKey(target, code, key = code) {
  target.dispatch('keydown', { code, key, repeat: false });
  target.dispatch('keyup', { code, key });
}

function selectAndRotate(target, canvas, reflector, code, steps) {
  clickCanvas(target, canvas, reflector.x, reflector.y);
  const key = code === 'KeyE' ? 'e' : 'q';
  for (let i = 0; i < steps; i += 1) {
    pressKey(target, code, key);
  }
}

function solveLevel4(target, canvas, game) {
  const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
  selectAndRotate(target, canvas, r1, 'KeyE', 4); // 25 -> 45 deg
  selectAndRotate(target, canvas, r2, 'KeyQ', 3); // 60 -> 45 deg
  selectAndRotate(target, canvas, r3, 'KeyQ', 3); // -30 -> -45 deg
  selectAndRotate(target, canvas, r4, 'KeyE', 3); // 30 -> 45 deg
}

describe('Phase 15 – Level 4 Full Gameplay ("The Gravity Clock")', () => {
  it('3, 4, 5. supports reflector selection/rotation, ignores partial optical paths, and illuminates receiver only when complete', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 4,
      progression: createUnlockedProgression(4),
    });
    const level = game.getActiveLevel();
    const [r1, r2, r3, r4] = level.reflectors;
    const [receiver] = level.receivers;

    // Initial state misaligned -> receiver off
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Unselected rotation does nothing
    const r1Initial = r1.angle;
    pressKey(target, 'KeyE', 'e');
    assert.equal(r1.angle, r1Initial);
    assert.equal(game.state.actions, 0);

    // Select each mirror independently and deselect safely
    for (const m of [r1, r2, r3, r4]) {
      clickCanvas(target, canvas, m.x, m.y);
      assert.equal(game.getSelectedReflector()?.id, m.id);
    }
    clickCanvas(target, canvas, 340, 290);
    assert.equal(game.getSelectedReflector(), null);

    // Align only R1, R2, R3 -> beam still misses receiver
    selectAndRotate(target, canvas, r1, 'KeyE', 4);
    selectAndRotate(target, canvas, r2, 'KeyQ', 3);
    selectAndRotate(target, canvas, r3, 'KeyQ', 3);
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Align R4 -> complete 4-bounce path illuminates SOLAR receiver
    selectAndRotate(target, canvas, r4, 'KeyE', 3);
    assert.equal(receiver.illuminated, true);
    assert.equal(game.getLastTrace().terminatedBy, 'receiver');
    assert.equal(game.state.status, 'completed');

    game.destroy();
  });

  it('6, 7, 8, 9, 10. drives 4-direction gravity with obstacles/hazards without initial false collision, and resets on genuine overlap', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 4,
      progression: createUnlockedProgression(4),
    });

    const h1InitialY = game.getActiveLevel().hazards[0].y;
    let collisionResets = 0;
    game.onHazardCollision(() => {
      collisionResets += 1;
    });

    // 10. No false collision at spawn or during initial DOWN settling onto solid shelf
    assert.equal(game.getHazardCollision().collided, false);
    for (let i = 0; i < 60; i += 1) {
      game.update(1 / 60);
    }
    assert.equal(collisionResets, 0);
    const body = game.getActiveLevel().gravityBody;
    assert.ok(body.y > 320 && body.y <= 357, `expected body resting on south shelf, got y=${body.y}`);

    // Rotate through LEFT (5), UP (10), RIGHT (15), DOWN (20) cleanly via actions
    const [r1] = game.getActiveLevel().reflectors;
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'LEFT');
    for (let i = 0; i < 40; i += 1) game.update(1 / 60);
    assert.equal(collisionResets, 0);
    assert.ok(body.x < 480 && body.x >= 449, `expected left obstacle stop near x=450, got ${body.x}`);

    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'UP');
    for (let i = 0; i < 40; i += 1) game.update(1 / 60);
    assert.equal(collisionResets, 0);
    assert.ok(body.y < 330 && body.y >= 289, `expected north obstacle stop near y=290, got ${body.y}`);

    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'RIGHT');
    for (let i = 0; i < 40; i += 1) game.update(1 / 60);
    assert.equal(collisionResets, 0);

    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.state.actions, 20);

    // 9. Mainspring movement & genuine hazard collision reset
    const level4 = game.getActiveLevel();
    const [h1] = level4.hazards;
    const h1BeforeStepY = h1.y;
    updateMainspringHazards([h1], 0.5);
    assert.notEqual(h1.y, h1BeforeStepY);

    level4.gravityBody.x = h1.x;
    level4.gravityBody.y = h1.y;
    game.update(0.05);

    assert.equal(collisionResets, 1);
    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getActiveLevel().hazards[0].y, h1InitialY);

    game.destroy();
  });

  it('11, 12, 13. completes Level 4 once, stops updates, unlocks Level 5, and loads Level 5 via NEXT LEVEL only when unlocked', () => {
    const storage = createMemoryStorage();
    const { target, canvas, calls } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 4,
      progression: createUnlockedProgression(4, storage),
    });

    let completionCount = 0;
    game.onLevelComplete(() => {
      completionCount += 1;
    });

    // Level 5 locked until Level 4 completion
    assert.equal(game.progression.isLevelUnlocked(5), false);
    assert.equal(game.goToNextLevel(), null);
    assert.equal(game.loadLevel(5), null);
    assert.equal(game.getNextLevelUiState().visible, false);

    calls.length = 0;
    solveLevel4(target, canvas, game);

    assert.equal(completionCount, 1);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(5), true);

    const nextUi = game.getNextLevelUiState();
    assert.equal(nextUi.visible, true);
    assert.equal(nextUi.showNextButton, true);
    assert.equal(nextUi.nextLevel, 5);
    assert.equal(nextUi.buttonText, 'NEXT LEVEL');
    assert.equal(nextUi.nextLabel, 'Next: Level 5');

    const [h1] = game.getActiveLevel().hazards;
    const h1YAtWin = h1.y;
    const actionsAtWin = game.state.actions;
    const r4AngleAtWin = game.getActiveLevel().reflectors[3].angle;

    // Gameplay updates & inputs stop after completion
    game.update(0.5);
    game.render(1.5);
    pressKey(target, 'KeyE', 'e');
    assert.equal(completionCount, 1);
    assert.equal(h1.y, h1YAtWin);
    assert.equal(game.state.actions, actionsAtWin);
    assert.equal(game.getActiveLevel().reflectors[3].angle, r4AngleAtWin);

    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('LEVEL 4 COMPLETE')));
    assert.ok(texts.some((t) => t.includes('THE GRAVITY CLOCK SOLVED')));

    game.destroy();

    // NEXT LEVEL loads Level 5 only when unlocked (checked using Level 5 harness factory)
    const manager5 = createLevelManager(
      new Map([
        [1, createLevel1Config],
        [2, createLevel2Config],
        [3, createLevel3Config],
        [4, createLevel4Config],
        [
          5,
          () => ({
            ...createLevel1Config(),
            id: 5,
            name: 'Final Horologium',
            difficulty: 'Master',
          }),
        ],
      ])
    );
    const h5 = createHarness();
    const game5 = initGame(h5.canvas, {
      target: h5.target,
      levelId: 4,
      levelManager: manager5,
      progression: createUnlockedProgression(4),
    });

    assert.equal(game5.goToNextLevel(), null); // blocked before Level 4 win
    solveLevel4(h5.target, h5.canvas, game5);
    assert.equal(game5.progression.isLevelUnlocked(5), true);
    const loaded5 = game5.goToNextLevel();
    assert.equal(loaded5?.id, 5);
    assert.equal(game5.state.currentLevel, 5);
    assert.equal(game5.state.actions, 0);

    game5.destroy();
  });

  it('14 & 15. restarts Level 4 cleanly without duplicate loops and preserves RESET GAME', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 4,
      progression: createUnlockedProgression(4, storage),
    });

    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    const initialAngles = game.getActiveLevel().reflectors.map((r) => r.angle);
    const initialBody = {
      x: game.getActiveLevel().gravityBody.x,
      y: game.getActiveLevel().gravityBody.y,
    };
    const initialHazards = game.getActiveLevel().hazards.map((h) => ({
      x: h.x,
      y: h.y,
      direction: h.direction,
    }));

    game.update(0.35);
    solveLevel4(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.state.actions, 13);
    assert.equal(game.getGravityState().name, 'UP');

    // Restart Level 4 via KeyR
    pressKey(target, 'KeyR', 'r');

    const reset = game.getActiveLevel();
    assert.equal(reset.id, 4);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(reset.receivers[0].illuminated, false);
    assert.equal(game.getNextLevelUiState().visible, false);
    assert.deepStrictEqual(
      reset.reflectors.map((r) => r.angle),
      initialAngles
    );
    assert.equal(reset.gravityBody.x, initialBody.x);
    assert.equal(reset.gravityBody.y, initialBody.y);
    assert.equal(reset.gravityBody.vx, 0);
    assert.equal(reset.gravityBody.vy, 0);
    assert.deepStrictEqual(
      reset.hazards.map((h) => ({ x: h.x, y: h.y, direction: h.direction })),
      initialHazards
    );
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    // Solve again then test RESET GAME cancel vs confirm
    solveLevel4(target, canvas, game);
    assert.equal(game.progression.isLevelUnlocked(5), true);

    assert.deepStrictEqual(game.requestResetGame(() => false), { reset: false, cancelled: true });
    assert.equal(game.getActiveLevel().id, 4);
    assert.equal(game.progression.isLevelUnlocked(5), true);

    assert.deepStrictEqual(game.requestResetGame(() => true), { reset: true, cancelled: false });
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.equal(game.progression.isLevelUnlocked(2), false);
    assert.equal(game.progression.isLevelUnlocked(5), false);
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);

    game.destroy();
  });
});
