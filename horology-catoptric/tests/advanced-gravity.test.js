import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import {
  DEFAULT_GRAVITY_CONFIG,
  createGravityBody,
  getGravityDirectionName,
  getGravityState,
  getGravityVector,
  registerSuccessfulAction,
  resetGravityBody,
  resolveBodyObstacleCollisions,
  stepAdvancedGravityMovement,
} from '../src/gravity.js';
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

describe('Phase 14 – Advanced Gravity Mechanics (src/gravity.js & Level 4 foundation)', () => {
  it('1 & 2. supports all four gravity directions and rotates clockwise every 5 successful actions', () => {
    const state = { status: 'playing', actions: 0, gravityDirection: 0 };
    assert.equal(getGravityDirectionName(state.gravityDirection), 'DOWN');
    assert.deepStrictEqual(getGravityVector(0), { x: 0, y: 1 });
    assert.deepStrictEqual(getGravityVector(1), { x: -1, y: 0 });
    assert.deepStrictEqual(getGravityVector(2), { x: 0, y: -1 });
    assert.deepStrictEqual(getGravityVector(3), { x: 1, y: 0 });

    const expectedAfterFive = ['LEFT', 'UP', 'RIGHT', 'DOWN'];
    for (let cycle = 0; cycle < expectedAfterFive.length; cycle += 1) {
      for (let i = 0; i < 4; i += 1) {
        const res = registerSuccessfulAction(state, { valid: true });
        assert.equal(res.rotated, false);
      }
      const fifth = registerSuccessfulAction(state, { valid: true });
      assert.equal(fifth.rotated, true);
      assert.equal(getGravityState(state).name, expectedAfterFive[cycle]);
    }
    assert.equal(state.actions, 20);
  });

  it('3. moves Level 4 gravity body consistently under all four gravity directions', () => {
    assert.ok(DEFAULT_GRAVITY_CONFIG && DEFAULT_GRAVITY_CONFIG.acceleration > 0);
    const config = { acceleration: 300, maxSpeed: 400, damping: 0 };

    const downBody = createGravityBody({ id: 'b-down', x: 480, y: 300, radius: 12 });
    stepAdvancedGravityMovement(downBody, 0, 0.2, config);
    assert.ok(downBody.y > 300 && downBody.vy > 0 && downBody.x === 480);

    const leftBody = createGravityBody({ id: 'b-left', x: 480, y: 300, radius: 12 });
    stepAdvancedGravityMovement(leftBody, 1, 0.2, config);
    assert.ok(leftBody.x < 480 && leftBody.vx < 0 && leftBody.y === 300);

    const upBody = createGravityBody({ id: 'b-up', x: 480, y: 300, radius: 12 });
    stepAdvancedGravityMovement(upBody, 2, 0.2, config);
    assert.ok(upBody.y < 300 && upBody.vy < 0 && upBody.x === 480);

    const rightBody = createGravityBody({ id: 'b-right', x: 480, y: 300, radius: 12 });
    stepAdvancedGravityMovement(rightBody, 3, 0.2, config);
    assert.ok(rightBody.x > 480 && rightBody.vx > 0 && rightBody.y === 300);
  });

  it('4. maintains delta-time consistency across single large step vs accumulated sub-steps', () => {
    const config = {
      acceleration: 280,
      maxSpeed: 260,
      damping: 1.2,
      maxSubstepSeconds: 1 / 120,
    };
    const coarseBody = createGravityBody({ id: 'coarse', x: 480, y: 300, radius: 12 });
    const fineBody = createGravityBody({ id: 'fine', x: 480, y: 300, radius: 12 });

    // Compare 5 steps of 0.1s (0.5s total) vs 30 steps of 1/60s (0.5s total)
    for (let i = 0; i < 5; i += 1) {
      stepAdvancedGravityMovement(coarseBody, 0, 0.1, config);
    }
    for (let i = 0; i < 30; i += 1) {
      stepAdvancedGravityMovement(fineBody, 0, 1 / 60, config);
    }

    assert.ok(
      Math.abs(coarseBody.y - fineBody.y) < 1.5,
      `expected delta-time consistency within 1.5px, got ${Math.abs(coarseBody.y - fineBody.y)}`
    );
    assert.ok(
      Math.abs(coarseBody.vy - fineBody.vy) < 2.0,
      `expected velocity consistency, got ${Math.abs(coarseBody.vy - fineBody.vy)}`
    );
  });

  it('5. clamps gravity body cleanly to both circular chamber and rectangular bounds', () => {
    const bounds = { cx: 480, cy: 324, radius: 200 };
    const circleBody = createGravityBody({ id: 'c-bound', x: 480, y: 500, radius: 12 });
    stepAdvancedGravityMovement(circleBody, 0, 1.0, { acceleration: 350, bounds });
    const dist = Math.hypot(circleBody.x - bounds.cx, circleBody.y - bounds.cy);
    assert.ok(dist <= bounds.radius - circleBody.radius + 1e-6);

    const rectBounds = { minX: 100, maxX: 300, minY: 100, maxY: 300 };
    const rectBody = createGravityBody({ id: 'r-bound', x: 285, y: 150, radius: 10 });
    stepAdvancedGravityMovement(rectBody, 3, 0.5, { acceleration: 300, bounds: rectBounds });
    assert.equal(rectBody.x, 290);
    assert.equal(rectBody.vx, 0);
  });

  it('6. resolves solid obstacle collisions without tunneling or triggering unexpected resets', () => {
    const obstacle = { id: 'wall-mid', x: 420, y: 330, width: 120, height: 20, blocksBody: true };
    const body = createGravityBody({ id: 'b-col', x: 480, y: 310, radius: 12 });

    stepAdvancedGravityMovement(body, 0, 0.4, {
      acceleration: 350,
      maxSpeed: 300,
      obstacles: [obstacle],
    });

    // Body must stop cleanly on top edge of obstacle (y = 330 - 12 = 318), never tunneling through
    assert.ok(body.y <= obstacle.y - body.radius + 1e-6, `expected y <= 318, got ${body.y}`);
    assert.equal(body.vy, 0);

    // Direct helper test on overlap pushes out smoothly
    body.y = 325;
    const result = resolveBodyObstacleCollisions(body, [obstacle]);
    assert.equal(result.collided, true);
    assert.ok(body.y <= obstacle.y - body.radius + 1e-6);
  });

  it('7 & 8. loads Level 4 ("The Gravity Clock") via NEXT LEVEL, handles gravity without reset, and restarts cleanly', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 3,
      progression: createUnlockedProgression(3, storage),
    });

    // Solve Level 3 first
    const [r1, r2, r3, r4] = game.getActiveLevel().reflectors;
    const [esc] = game.getActiveLevel().escapements;
    const rot = (m, code, n) => {
      canvas.dispatch('mousedown', { button: 0, clientX: m.x, clientY: m.y });
      target.dispatch('mouseup', { button: 0 });
      for (let i = 0; i < n; i += 1) {
        target.dispatch('keydown', { code, repeat: false });
        target.dispatch('keyup', { code });
      }
    };
    rot(r1, 'KeyE', 2);
    rot(r2, 'KeyE', 3);
    rot(r3, 'KeyQ', 2);
    rot(r4, 'KeyE', 3);
    canvas.dispatch('mousedown', { button: 0, clientX: esc.x, clientY: esc.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.state.status, 'completed');

    // NEXT LEVEL loads Level 4 and does NOT unlock Level 5 prematurely
    const level4 = game.goToNextLevel();
    assert.equal(level4?.id, 4);
    assert.equal(level4?.name, 'The Gravity Clock');
    assert.ok(level4.gravityConfig && level4.gravityConfig.enabled);
    assert.ok(level4.gravityBody);
    assert.equal(game.state.currentLevel, 4);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.progression.isLevelUnlocked(5), false);

    let collisionResets = 0;
    game.onHazardCollision(() => {
      collisionResets += 1;
    });

    // Advance Level 4 simulation under all 4 gravity directions; solid obstacle collision must not reset
    const initialBodyPos = { x: level4.gravityBody.x, y: level4.gravityBody.y };
    for (let step = 0; step < 30; step += 1) {
      game.update(1 / 60);
    }
    assert.equal(collisionResets, 0);
    assert.equal(game.state.status, 'playing');
    assert.ok(
      level4.gravityBody.y !== initialBodyPos.y || level4.gravityBody.x !== initialBodyPos.x,
      'Level 4 body should move under active gravity'
    );

    // Rotate gravity through 5 actions -> LEFT and keep updating cleanly
    for (let i = 0; i < 5; i += 1) {
      game.performAction({ type: 'test', valid: true });
    }
    assert.equal(game.getGravityState().name, 'LEFT');
    for (let step = 0; step < 30; step += 1) {
      game.update(1 / 60);
    }
    assert.equal(collisionResets, 0);

    // Restart Level 4 resets gravity, actions, and body initial position/velocity
    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    target.dispatch('keyup', { code: 'KeyR', key: 'r' });

    const resetL4 = game.getActiveLevel();
    assert.equal(resetL4.id, 4);
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(resetL4.gravityBody.x, initialBodyPos.x);
    assert.equal(resetL4.gravityBody.y, initialBodyPos.y);
    assert.equal(resetL4.gravityBody.vx, 0);
    assert.equal(resetL4.gravityBody.vy, 0);
    assert.equal(game.progression.isLevelUnlocked(5), false);
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    // Explicitly resetGravityBody restores any mutated body
    resetL4.gravityBody.x += 50;
    resetL4.gravityBody.vx = 120;
    resetGravityBody(resetL4.gravityBody);
    assert.equal(resetL4.gravityBody.x, initialBodyPos.x);
    assert.equal(resetL4.gravityBody.vx, 0);

    game.destroy();
  });

  it('9 & 10. preserves Levels 1–3 configurations and supports RESET GAME from Level 4', () => {
    const manager = createLevelManager();
    assert.deepStrictEqual(manager.getSupportedLevelIds(), [1, 2, 3, 4]);
    assert.throws(() => manager.loadLevel(5), /level 5/i);

    assert.equal(createLevel1Config().reflectors.length, 2);
    assert.equal(createLevel2Config().reflectors.length, 3);
    assert.equal(createLevel3Config().reflectors.length, 4);

    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 4,
      progression: createUnlockedProgression(4, storage),
    });
    assert.equal(game.getActiveLevel().id, 4);

    const cancelled = game.requestResetGame(() => false);
    assert.deepStrictEqual(cancelled, { reset: false, cancelled: true });
    assert.equal(game.getActiveLevel().id, 4);
    assert.equal(game.progression.isLevelUnlocked(4), true);

    const confirmed = game.requestResetGame(() => true);
    assert.deepStrictEqual(confirmed, { reset: true, cancelled: false });
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.equal(game.progression.isLevelUnlocked(4), false);
    assert.equal(game.getActiveLevel().id, 1);

    game.destroy();
  });
});
