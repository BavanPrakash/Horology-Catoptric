import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { createLevelManager } from '../src/levels/index.js';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevel3Config } from '../src/levels/level3.js';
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

function createUnlockedLevel3Progression(storage = null) {
  const progression = createProgressionManager({ storage });
  progression.completeLevel(1);
  progression.completeLevel(2);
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

function pressKey(target, code, key) {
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

function solveLevel3(target, canvas, game) {
  const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
  const [esc] = game.getActiveLevel().escapements;
  selectAndRotate(target, canvas, r1, 'KeyE', 2);
  selectAndRotate(target, canvas, r2, 'KeyE', 3);
  selectAndRotate(target, canvas, r3, 'KeyQ', 2);
  selectAndRotate(target, canvas, r4, 'KeyE', 3);
  clickCanvas(target, canvas, esc.x, esc.y);
}

describe('Phase 13 – Level 3 Final Gameplay ("The Broken Escapement")', () => {
  it('1. selects and rotates all four reflectors independently and ignores unselected/clamped rotations', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedLevel3Progression(),
    });
    const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
    const initialR1Angle = r1.angle;

    // Unselected keyboard rotation is ignored without incrementing actions
    pressKey(target, 'KeyE', 'e');
    assert.equal(r1.angle, initialR1Angle);
    assert.equal(game.state.actions, 0);

    // Select each of the 4 reflectors independently via pointer click
    for (const mirror of [r1, r2, r3, r4]) {
      clickCanvas(target, canvas, mirror.x, mirror.y);
      assert.equal(game.getSelectedReflector()?.id, mirror.id);
    }

    // Deselect via empty space click
    clickCanvas(target, canvas, 340, 290);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(game.state.actions, 0);

    // Rotate each reflector and verify clamping bounds at maxAngle
    clickCanvas(target, canvas, r4.x, r4.y);
    pressKey(target, 'ArrowRight', 'ArrowRight');
    assert.ok(r4.angle > Math.PI / 4 - 3 * r4.rotationStep);
    r4.angle = r4.maxAngle;
    const beforeClamped = game.state.actions;
    pressKey(target, 'KeyE', 'e');
    assert.equal(r4.angle, r4.maxAngle);
    assert.equal(game.state.actions, beforeClamped);

    game.destroy();
  });

  it('2. recalculates path on escapement open/close toggles and leaves receiver unlit for incomplete paths', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedLevel3Progression(),
    });
    const level = game.getActiveLevel();
    const [r1, r2, r3, r4] = level.reflectors;
    const [esc] = level.escapements;
    const [receiver] = level.receivers;

    // Open escapement before mirrors are aligned -> still misses receiver
    clickCanvas(target, canvas, esc.x, esc.y);
    assert.equal(esc.state, 'exit-released');
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Align Mirrors I, II, III (still missing IV) -> unilluminated
    selectAndRotate(target, canvas, r1, 'KeyE', 2);
    selectAndRotate(target, canvas, r2, 'KeyE', 3);
    selectAndRotate(target, canvas, r3, 'KeyQ', 2);
    assert.equal(receiver.illuminated, false);

    // Re-close escapement before aligning Mirror IV -> blocked at occluder again
    clickCanvas(target, canvas, esc.x, esc.y);
    assert.equal(esc.state, 'entry-locked');
    selectAndRotate(target, canvas, r4, 'KeyE', 3);
    assert.equal(game.getLastTrace().terminatedBy, 'occluder');
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Open escapement now that all 4 mirrors align -> completes Level 3
    clickCanvas(target, canvas, esc.x, esc.y);
    assert.equal(esc.state, 'exit-released');
    assert.equal(receiver.illuminated, true);
    assert.equal(game.getLastTrace().terminatedBy, 'receiver');
    assert.equal(game.state.status, 'completed');

    game.destroy();
  });

  it('3. completes Level 3 once, freezes gameplay updates, renders completion plaque, and enforces NEXT LEVEL unlock guard for Level 4', () => {
    const storage = createMemoryStorage();
    const { target, canvas, calls } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 3,
      progression: createUnlockedLevel3Progression(storage),
    });

    let completionCount = 0;
    game.onLevelComplete(() => {
      completionCount += 1;
    });

    // Cannot go to Level 4 before completing Level 3
    assert.equal(game.progression.isLevelUnlocked(4), false);
    assert.equal(game.goToNextLevel(), null);
    assert.equal(game.getNextLevelUiState().visible, false);

    calls.length = 0;
    solveLevel3(target, canvas, game);

    assert.equal(completionCount, 1);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(4), true);

    const nextUi = game.getNextLevelUiState();
    assert.equal(nextUi.visible, true);
    assert.equal(nextUi.showNextButton, true);
    assert.equal(nextUi.nextLevel, 4);
    assert.equal(nextUi.buttonText, 'NEXT LEVEL');
    assert.equal(nextUi.nextLabel, 'Next: Level 4');

    const [h1] = game.getActiveLevel().hazards;
    const hazardXAtWin = h1.x;
    const actionsAtWin = game.state.actions;
    const bodyXAtWin = game.getActiveLevel().gravityBody.x;
    const angle1AtWin = game.getActiveLevel().reflectors[0].angle;

    // Gameplay, hazard, gravity, and inputs stay frozen after completion
    game.update(0.5);
    game.render(1.2);
    pressKey(target, 'KeyE', 'e');
    clickCanvas(target, canvas, game.getActiveLevel().escapements[0].x, game.getActiveLevel().escapements[0].y);

    assert.equal(completionCount, 1);
    assert.equal(h1.x, hazardXAtWin);
    assert.equal(game.getActiveLevel().gravityBody.x, bodyXAtWin);
    assert.equal(game.state.actions, actionsAtWin);
    assert.equal(game.getActiveLevel().reflectors[0].angle, angle1AtWin);

    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('LEVEL 3 COMPLETE')));
    assert.ok(texts.some((t) => t.includes('THE BROKEN ESCAPEMENT SOLVED')));

    // Calling goToNextLevel() after Level 3 win loads Level 4 ("The Gravity Clock")
    const loaded4 = game.goToNextLevel();
    assert.equal(loaded4?.id, 4);
    assert.equal(loaded4?.name, 'The Gravity Clock');
    assert.equal(game.progression.isLevelUnlocked(5), false);

    game.destroy();

    // Verify NEXT LEVEL loads Level 4 when Level 4 is unlocked & registered on LevelManager
    const managerWithLevel4 = createLevelManager(
      new Map([
        [1, createLevel1Config],
        [2, createLevel2Config],
        [3, createLevel3Config],
        [
          4,
          () => ({
            ...createLevel1Config(),
            id: 4,
            name: 'Chronometer Vault',
            difficulty: 'Expert',
          }),
        ],
      ])
    );
    const harness4 = createHarness();
    const game4 = initGame(harness4.canvas, {
      target: harness4.target,
      levelId: 3,
      levelManager: managerWithLevel4,
      progression: createUnlockedLevel3Progression(),
    });
    assert.equal(game4.goToNextLevel(), null); // still locked before Level 3 win
    solveLevel3(harness4.target, harness4.canvas, game4);
    assert.equal(game4.progression.isLevelUnlocked(4), true);
    const level4Loaded = game4.goToNextLevel();
    assert.equal(level4Loaded?.id, 4);
    assert.equal(game4.state.currentLevel, 4);
    assert.equal(game4.state.actions, 0);
    game4.destroy();
  });

  it('4. restarts Level 3 cleanly via KeyR after completion without duplicating listeners or RAF loops', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedLevel3Progression(),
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

    game.update(0.25);
    solveLevel3(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.state.actions, 11);
    assert.equal(game.getGravityState().name, 'UP');

    // Press KeyR to restart Level 3
    pressKey(target, 'KeyR', 'r');

    const reset = game.getActiveLevel();
    assert.equal(reset.id, 3);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(reset.escapements[0].state, 'entry-locked');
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
    assert.equal(game.progression.isLevelUnlocked(4), true);

    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    game.destroy();
  });

  it('5. rotates gravity through all 4 directions every 5 Level 3 actions and handles hazard collision reset + RESET GAME', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 3,
      progression: createUnlockedLevel3Progression(storage),
    });

    const [r1] = game.getActiveLevel().reflectors;
    const [esc] = game.getActiveLevel().escapements;

    // 4 mirror rotations + 1 escapement toggle -> 5 actions -> LEFT
    selectAndRotate(target, canvas, r1, 'KeyE', 4);
    clickCanvas(target, canvas, esc.x, esc.y);
    assert.equal(game.state.actions, 5);
    assert.equal(game.getGravityState().name, 'LEFT');

    // +5 actions -> UP
    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.state.actions, 10);
    assert.equal(game.getGravityState().name, 'UP');

    // +5 actions -> RIGHT
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.state.actions, 15);
    assert.equal(game.getGravityState().name, 'RIGHT');

    // +5 actions -> DOWN
    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.state.actions, 20);
    assert.equal(game.getGravityState().name, 'DOWN');

    // Trigger hazard collision on Level 3 counterweight -> clean Level 3 reset
    const level3 = game.getActiveLevel();
    const [h1] = level3.hazards;
    level3.gravityBody.x = h1.x + h1.speed * 0.05 * h1.direction;
    level3.gravityBody.y = h1.y;
    game.update(0.05);

    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getActiveLevel().escapements[0].state, 'entry-locked');

    // Complete Level 3, then test RESET GAME cancel vs confirm
    solveLevel3(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(4), true);

    const cancel = game.requestResetGame(() => false);
    assert.deepStrictEqual(cancel, { reset: false, cancelled: true });
    assert.equal(game.getActiveLevel().id, 3);
    assert.equal(game.progression.isLevelUnlocked(4), true);
    assert.ok(storage.getItem(PROGRESSION_STORAGE_KEY) !== null);

    const confirmed = game.requestResetGame(() => true);
    assert.deepStrictEqual(confirmed, { reset: true, cancelled: false });
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.equal(game.progression.isLevelUnlocked(4), false);
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);

    game.destroy();
  });
});
