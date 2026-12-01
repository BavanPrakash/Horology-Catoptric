import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, getStateGravityInfo } from '../src/state.js';
import { initGame } from '../game.js';
import {
  ACTIONS_PER_ROTATION,
  GRAVITY_DIRECTIONS,
  getGravityDirectionName,
  getGravityState,
  getGravityVector,
  registerSuccessfulAction,
  resetGravityState,
  stepGravityMovement,
} from '../src/gravity.js';

function createInteractiveHarness() {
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

  return { target, canvas, calls };
}

describe('gravity system and action counter (gravity.js)', () => {
  it('1. initializes with gravity facing DOWN', () => {
    const state = createInitialState();
    const gravity = getGravityState(state);

    assert.equal(state.gravityDirection, 0);
    assert.equal(gravity.direction, 0);
    assert.equal(gravity.name, 'DOWN');
    assert.deepStrictEqual(gravity.vector, { x: 0, y: 1 });
    assert.equal(ACTIONS_PER_ROTATION, 5);
    assert.equal(GRAVITY_DIRECTIONS.length, 4);
  });

  it('2. returns accurate gravity vectors for all four clockwise directions', () => {
    assert.deepStrictEqual(getGravityVector(0), { x: 0, y: 1 });   // DOWN
    assert.deepStrictEqual(getGravityVector(1), { x: -1, y: 0 });  // LEFT
    assert.deepStrictEqual(getGravityVector(2), { x: 0, y: -1 });  // UP
    assert.deepStrictEqual(getGravityVector(3), { x: 1, y: 0 });   // RIGHT

    assert.equal(getGravityDirectionName(0), 'DOWN');
    assert.equal(getGravityDirectionName(1), 'LEFT');
    assert.equal(getGravityDirectionName(2), 'UP');
    assert.equal(getGravityDirectionName(3), 'RIGHT');
  });

  it('3. keeps gravity unchanged as DOWN for the first four successful actions', () => {
    const state = createInitialState();

    for (let i = 1; i <= 4; i += 1) {
      const result = registerSuccessfulAction(state);
      assert.equal(result.accepted, true);
      assert.equal(result.rotated, false);
      assert.equal(state.actions, i);
      assert.equal(state.gravityDirection, 0);
      assert.equal(getGravityDirectionName(state.gravityDirection), 'DOWN');
    }
  });

  it('4. rotates gravity clockwise to LEFT on the fifth successful action', () => {
    const state = createInitialState();
    let lastResult = null;

    for (let i = 1; i <= 5; i += 1) {
      lastResult = registerSuccessfulAction(state);
    }

    assert.equal(lastResult.accepted, true);
    assert.equal(lastResult.rotated, true);
    assert.equal(state.actions, 5);
    assert.equal(state.gravityDirection, 1);
    assert.equal(getGravityDirectionName(state.gravityDirection), 'LEFT');
    assert.deepStrictEqual(getGravityVector(state.gravityDirection), { x: -1, y: 0 });
  });

  it('5. rotates gravity to UP on the tenth successful action', () => {
    const state = createInitialState();
    for (let i = 1; i <= 10; i += 1) {
      registerSuccessfulAction(state);
    }

    assert.equal(state.actions, 10);
    assert.equal(state.gravityDirection, 2);
    assert.equal(getGravityDirectionName(state.gravityDirection), 'UP');
    assert.deepStrictEqual(getGravityVector(state.gravityDirection), { x: 0, y: -1 });
  });

  it('6. rotates gravity to RIGHT on the fifteenth successful action', () => {
    const state = createInitialState();
    for (let i = 1; i <= 15; i += 1) {
      registerSuccessfulAction(state);
    }

    assert.equal(state.actions, 15);
    assert.equal(state.gravityDirection, 3);
    assert.equal(getGravityDirectionName(state.gravityDirection), 'RIGHT');
    assert.deepStrictEqual(getGravityVector(state.gravityDirection), { x: 1, y: 0 });
  });

  it('7. returns gravity to DOWN on the twentieth successful action', () => {
    const state = createInitialState();
    for (let i = 1; i <= 20; i += 1) {
      registerSuccessfulAction(state);
    }

    assert.equal(state.actions, 20);
    assert.equal(state.gravityDirection, 0);
    assert.equal(getGravityDirectionName(state.gravityDirection), 'DOWN');
    assert.deepStrictEqual(getGravityVector(state.gravityDirection), { x: 0, y: 1 });
  });

  it('8. ignores invalid actions without incrementing the counter or rotating gravity', () => {
    const state = createInitialState();
    for (let i = 1; i <= 4; i += 1) {
      registerSuccessfulAction(state);
    }

    const invalid1 = registerSuccessfulAction(state, { valid: false });
    const invalid2 = registerSuccessfulAction(state, false);
    assert.equal(invalid1.accepted, false);
    assert.equal(invalid1.rotated, false);
    assert.equal(invalid2.accepted, false);
    assert.equal(state.actions, 4);
    assert.equal(state.gravityDirection, 0);

    // Also rejects actions when game is not playing
    state.status = 'paused';
    const pausedAttempt = registerSuccessfulAction(state, { valid: true });
    assert.equal(pausedAttempt.accepted, false);
    assert.equal(state.actions, 4);
  });

  it('9. calculates cycle actions, actions remaining, and rotation count accurately', () => {
    const state = createInitialState();
    assert.deepStrictEqual(getGravityState(state), {
      direction: 0,
      name: 'DOWN',
      angleDegrees: 0,
      vector: { x: 0, y: 1 },
      totalActions: 0,
      cycleActions: 0,
      actionsRemaining: 5,
      rotationCount: 0,
      threshold: 5,
    });

    registerSuccessfulAction(state);
    registerSuccessfulAction(state);
    registerSuccessfulAction(state);
    assert.deepStrictEqual(getGravityState(state), {
      direction: 0,
      name: 'DOWN',
      angleDegrees: 0,
      vector: { x: 0, y: 1 },
      totalActions: 3,
      cycleActions: 3,
      actionsRemaining: 2,
      rotationCount: 0,
      threshold: 5,
    });

    registerSuccessfulAction(state);
    registerSuccessfulAction(state);
    assert.deepStrictEqual(getGravityState(state), {
      direction: 1,
      name: 'LEFT',
      angleDegrees: 90,
      vector: { x: -1, y: 0 },
      totalActions: 5,
      cycleActions: 0,
      actionsRemaining: 5,
      rotationCount: 1,
      threshold: 5,
    });
  });

  it('10 & 11. updates velocity and position with gravity direction and delta time within boundaries', () => {
    const body = { x: 100, y: 100, vx: 0, vy: 0, radius: 10 };

    // DOWN (0, 1) with acceleration 200 for dt = 0.5s -> vy = 100, y = 100 + 50 = 150
    stepGravityMovement(body, 0, 0.5, { acceleration: 200 });
    assert.equal(body.vx, 0);
    assert.equal(body.vy, 100);
    assert.equal(body.x, 100);
    assert.equal(body.y, 150);

    // Zero or negative dt leaves body unchanged
    stepGravityMovement(body, 1, 0, { acceleration: 200 });
    stepGravityMovement(body, 1, -0.25, { acceleration: 200 });
    assert.equal(body.x, 100);
    assert.equal(body.y, 150);

    // LEFT (-1, 0) with boundary clamping at minX = 80 (with radius 10 -> min center x = 90)
    const leftBody = { x: 95, y: 100, vx: 0, vy: 0, radius: 10 };
    stepGravityMovement(leftBody, 1, 1.0, {
      acceleration: 100,
      bounds: { minX: 80, maxX: 300, minY: 0, maxY: 300 },
    });
    assert.equal(leftBody.x, 90);
    assert.equal(leftBody.vx, 0);
  });

  it('12. preserves existing game state fields across gravity rotations and resets cleanly', () => {
    const state = createInitialState();
    state.reflectors.push({ id: 'ref-1' });
    state.receivers.push({ id: 'rec-1' });

    for (let i = 0; i < 7; i += 1) {
      registerSuccessfulAction(state);
    }

    assert.equal(state.currentLevel, 1);
    assert.equal(state.status, 'playing');
    assert.deepStrictEqual(state.reflectors, [{ id: 'ref-1' }]);
    assert.deepStrictEqual(state.receivers, [{ id: 'rec-1' }]);
    assert.deepStrictEqual(state.hazards, []);
    assert.equal(state.actions, 7);
    assert.equal(state.gravityDirection, 1);

    resetGravityState(state);
    assert.equal(state.actions, 0);
    assert.equal(state.gravityDirection, 0);
    assert.equal(getStateGravityInfo(state).name, 'DOWN');
  });
});

describe('InputManager and initGame gravity integration', () => {
  it('counts only valid discrete actions and ignores mousemove, repeats, and invalid clicks', () => {
    const { target, canvas } = createInteractiveHarness();
    const game = initGame(canvas, { target });

    // Mouse movement should never increment actions
    canvas.dispatch('mousemove', { clientX: 480, clientY: 300 });
    canvas.dispatch('mousemove', { clientX: 500, clientY: 320 });
    assert.equal(game.state.actions, 0);

    // Right click and left click outside the pocketwatch chamber should not count
    canvas.dispatch('mousedown', { button: 2, clientX: 480, clientY: 324 });
    canvas.dispatch('mousedown', { button: 0, clientX: 10, clientY: 10 });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.state.actions, 0);

    // Repeated keydown should only count once until keyup
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: true });
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    target.dispatch('keyup', { code: 'Space', key: ' ' });
    assert.equal(game.state.actions, 1);

    // 4 more valid actions (3 Space + 1 valid click inside watch dial) -> 5 actions -> LEFT
    for (let i = 0; i < 3; i += 1) {
      target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
      target.dispatch('keyup', { code: 'Space', key: ' ' });
    }
    canvas.dispatch('mousedown', { button: 0, clientX: 480, clientY: 324 });
    target.dispatch('mouseup', { button: 0 });

    assert.equal(game.state.actions, 5);
    assert.equal(game.state.gravityDirection, 1);
    assert.equal(game.getGravityState().name, 'LEFT');

    // Unsuccessful interaction via validator should not count
    const rejected = game.performAction({ type: 'interact', valid: false });
    assert.equal(rejected.accepted, false);
    assert.equal(game.state.actions, 5);

    game.destroy();
  });
});
