import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { createProgressionManager } from '../src/progression.js';

function createUnlockedLevel2Progression() {
  const progression = createProgressionManager({ storage: null });
  progression.completeLevel(1);
  return progression;
}

function createLevel2GameplayHarness() {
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

function selectAndRotate(target, canvas, reflector, keyCode, steps) {
  canvas.dispatch('mousedown', { button: 0, clientX: reflector.x, clientY: reflector.y });
  target.dispatch('mouseup', { button: 0 });

  const key = keyCode === 'KeyE' ? 'e' : 'q';
  for (let i = 0; i < steps; i += 1) {
    target.dispatch('keydown', { code: keyCode, key, repeat: false });
    target.dispatch('keyup', { code: keyCode, key });
  }
}

function solveLevel2(target, canvas, game) {
  const [r1, r2, r3] = game.getActiveLevel().reflectors;
  // Reflector I: 30 deg -> 45 deg (+3 CW)
  selectAndRotate(target, canvas, r1, 'KeyE', 3);
  // Reflector II: -60 deg -> -45 deg (+3 CW)
  selectAndRotate(target, canvas, r2, 'KeyE', 3);
  // Reflector III: -30 deg -> -45 deg (-3 CCW)
  selectAndRotate(target, canvas, r3, 'KeyQ', 3);
}

describe('Phase 11 – Level 2 full gameplay, collision reset, and completion', () => {
  it('1, 2, 3. selects and rotates all 3 Level 2 reflectors and activates receiver only on correct optical path', () => {
    const { target, canvas } = createLevel2GameplayHarness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });
    const level = game.getActiveLevel();
    const [r1, r2, r3] = level.reflectors;
    const [receiver] = level.receivers;

    // 3. Initially misaligned -> receiver inactive
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Align only Mirror I and II -> still incomplete
    selectAndRotate(target, canvas, r1, 'KeyE', 3);
    assert.equal(game.getSelectedReflector()?.id, r1.id);
    assert.equal(receiver.illuminated, false);

    selectAndRotate(target, canvas, r2, 'KeyE', 3);
    assert.equal(game.getSelectedReflector()?.id, r2.id);
    assert.equal(receiver.illuminated, false);

    // Align Mirror III -> full 3-mirror optical path reaches receiver
    selectAndRotate(target, canvas, r3, 'KeyQ', 3);
    assert.equal(receiver.illuminated, true);
    assert.deepStrictEqual(game.getLastTrace().illuminatedReceiverIds, [receiver.id]);
    assert.equal(game.state.status, 'completed');

    game.destroy();
  });

  it('4 & 11. triggers Level 2 completion only once and stops gameplay, hazard, and input updates after completion', () => {
    const { target, canvas, calls } = createLevel2GameplayHarness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });

    let completionCount = 0;
    game.onLevelComplete(() => {
      completionCount += 1;
    });

    solveLevel2(target, canvas, game);
    assert.equal(completionCount, 1);
    assert.equal(game.state.status, 'completed');

    const [h1] = game.getActiveLevel().hazards;
    const hazardXAtWin = h1.x;
    const actionsAtWin = game.state.actions;
    const angle3AtWin = game.getActiveLevel().reflectors[2].angle;

    // Subsequent updates (hazards/gravity), renders, and inputs must not alter completed state
    game.update(0.5);
    game.render(1.5);
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    canvas.dispatch('mousedown', { button: 0, clientX: h1.x, clientY: h1.y });
    target.dispatch('mouseup', { button: 0 });

    assert.equal(completionCount, 1);
    assert.equal(h1.x, hazardXAtWin);
    assert.equal(game.state.actions, actionsAtWin);
    assert.equal(game.getActiveLevel().reflectors[2].angle, angle3AtWin);

    calls.length = 0;
    game.render(2.0);
    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('LEVEL 2 COMPLETE')));
    assert.ok(texts.some((t) => t.includes('THE SLIPPING MAINSPRING SOLVED')));

    game.destroy();
  });

  it('5, 6, 7. detects mainspring collision during Level 2 gameplay, resets puzzle once, and avoids repeated resets', () => {
    const { target, canvas } = createLevel2GameplayHarness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });

    let collisionResets = 0;
    game.onHazardCollision(() => {
      collisionResets += 1;
    });

    // At initial spawn, gravityBody and hazards must NOT already be colliding
    assert.equal(game.getHazardCollision().collided, false);

    // Modify Level 2 puzzle state first (rotate mirror, advance actions/gravity)
    const [r1] = game.getActiveLevel().reflectors;
    const initialR1Angle = r1.angle;
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.state.actions, 5);
    assert.equal(game.getGravityState().name, 'LEFT');

    // Move gravityBody directly onto moving mainspring hazard and advance one frame
    const level2 = game.getActiveLevel();
    const [h1] = level2.hazards;
    const initialH1X = h1.x;
    const initialH1Dir = h1.direction;
    level2.gravityBody.x = h1.x + h1.speed * 0.05 * h1.direction;
    level2.gravityBody.y = h1.y;

    game.update(0.05);

    // Collision triggered exactly 1 reset and restored all Level 2 initial state
    assert.equal(collisionResets, 1);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(game.getActiveLevel().reflectors[0].angle, initialR1Angle);
    assert.equal(game.getActiveLevel().receivers[0].illuminated, false);
    assert.equal(game.getActiveLevel().hazards[0].x, initialH1X);
    assert.equal(game.getActiveLevel().hazards[0].direction, initialH1Dir);
    assert.equal(game.getHazardCollision().collided, false);

    // Next normal update frame does NOT repeatedly reset
    game.update(0.05);
    assert.equal(collisionResets, 1);

    game.destroy();
  });

  it('8 & 9. rotates gravity clockwise every 5 successful actions across all 4 directions in Level 2', () => {
    const { target, canvas } = createLevel2GameplayHarness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });
    const [r1] = game.getActiveLevel().reflectors;

    // 5 actions -> LEFT
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'LEFT');
    assert.deepStrictEqual(game.getGravityState().vector, { x: -1, y: 0 });

    // 10 actions -> UP
    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'UP');
    assert.deepStrictEqual(game.getGravityState().vector, { x: 0, y: -1 });

    // 15 actions -> RIGHT
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'RIGHT');
    assert.deepStrictEqual(game.getGravityState().vector, { x: 1, y: 0 });

    // 20 actions -> DOWN
    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.deepStrictEqual(game.getGravityState().vector, { x: 0, y: 1 });

    game.destroy();
  });

  it('10 & 12. restarting Level 2 restores all state without creating duplicate listeners or animation loops', () => {
    const { target, canvas } = createLevel2GameplayHarness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });

    let rafCount = 0;
    game.start(() => {
      rafCount += 1;
      return rafCount;
    });
    const baseRafCount = rafCount;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    const initialAngles = game.getActiveLevel().reflectors.map((r) => r.angle);
    const initialHazards = game.getActiveLevel().hazards.map((h) => ({
      x: h.x,
      y: h.y,
      direction: h.direction,
    }));
    const initialBody = {
      x: game.getActiveLevel().gravityBody.x,
      y: game.getActiveLevel().gravityBody.y,
    };

    game.update(0.3);
    solveLevel2(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.state.actions, 9);
    assert.equal(game.getGravityState().name, 'LEFT');

    // Press R to restart Level 2
    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    target.dispatch('keyup', { code: 'KeyR', key: 'r' });

    const resetLevel = game.getActiveLevel();
    assert.equal(resetLevel.id, 2);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(resetLevel.receivers[0].illuminated, false);
    assert.deepStrictEqual(
      resetLevel.reflectors.map((r) => r.angle),
      initialAngles
    );
    assert.deepStrictEqual(
      resetLevel.hazards.map((h) => ({ x: h.x, y: h.y, direction: h.direction })),
      initialHazards
    );
    assert.equal(resetLevel.gravityBody.x, initialBody.x);
    assert.equal(resetLevel.gravityBody.y, initialBody.y);
    assert.equal(resetLevel.gravityBody.vx, 0);
    assert.equal(resetLevel.gravityBody.vy, 0);

    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);
    assert.equal(rafCount, baseRafCount);

    game.destroy();
  });
});
