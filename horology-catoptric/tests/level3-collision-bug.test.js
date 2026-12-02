import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { checkMainspringCollision, updateMainspringHazards } from '../src/hazards/mainspring.js';
import { createProgressionManager } from '../src/progression.js';

function createUnlockedProgression(uptoLevel = 3) {
  const progression = createProgressionManager({ storage: null });
  for (let i = 1; i < uptoLevel; i += 1) {
    progression.completeLevel(i);
  }
  return progression;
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

function simulateTime(game, totalSeconds, stepSeconds = 1 / 60) {
  const steps = Math.round(totalSeconds / stepSeconds);
  for (let i = 0; i < steps; i += 1) {
    game.update(stepSeconds);
    game.render(i * stepSeconds);
  }
}

describe('Level 3 Mainspring Collision Regression Suite', () => {
  it('1. energy ball at its initial spawn position does not trigger a false collision', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    let collisionEvents = 0;
    game.onHazardCollision(() => {
      collisionEvents += 1;
    });

    assert.equal(game.getHazardCollision().collided, false);
    assert.equal(game.getHazardCollision().touching, false);
    assert.equal(collisionEvents, 0);
    assert.equal(game.state.status, 'playing');

    game.destroy();
  });

  it('2. initial RIGHT movement does not cause an incorrect reset', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    let collisionEvents = 0;
    game.onHazardCollision(() => {
      collisionEvents += 1;
    });

    const [r1] = game.getActiveLevel().reflectors;
    const initialAngle = r1.angle;

    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    target.dispatch('keydown', { code: 'ArrowRight', key: 'ArrowRight', repeat: false });
    target.dispatch('keyup', { code: 'ArrowRight', key: 'ArrowRight' });

    // Advance 3 seconds of live simulation after RIGHT input
    simulateTime(game, 3.0);

    assert.equal(collisionEvents, 0);
    assert.equal(game.state.actions, 1);
    assert.ok(r1.angle > initialAngle, 'reflector angle should be preserved (not reset)');

    game.destroy();
  });

  it('3. initial CLICK interaction does not cause an incorrect reset', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    let collisionEvents = 0;
    game.onHazardCollision(() => {
      collisionEvents += 1;
    });

    const [esc] = game.getActiveLevel().escapements;
    canvas.dispatch('mousedown', { button: 0, clientX: esc.x, clientY: esc.y });
    target.dispatch('mouseup', { button: 0 });

    // Advance 3 seconds of live simulation after CLICK interaction
    simulateTime(game, 3.0);

    assert.equal(collisionEvents, 0);
    assert.equal(game.state.actions, 1);
    assert.equal(esc.state, 'exit-released', 'escapement toggle must persist without false collision reset');

    game.destroy();
  });

  it('4. energy ball travels freely across initial gravity and first two rotations without false collision', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    let collisionEvents = 0;
    game.onHazardCollision(() => {
      collisionEvents += 1;
    });

    const body = game.getActiveLevel().gravityBody;
    const startY = body.y;

    // Initial DOWN travel for 2s
    simulateTime(game, 2.0);
    assert.equal(collisionEvents, 0);
    assert.ok(body.y > startY + 50, 'energy ball should travel away from spawn safely');

    // Trigger 5 actions -> gravity LEFT, simulate 2s
    const [r1] = game.getActiveLevel().reflectors;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.getGravityState().name, 'LEFT');
    simulateTime(game, 2.0);
    assert.equal(collisionEvents, 0);

    // Trigger 5 more actions -> gravity UP, simulate 2s
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
      target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    }
    assert.equal(game.getGravityState().name, 'UP');
    simulateTime(game, 2.0);
    assert.equal(collisionEvents, 0);

    game.destroy();
  });

  it('5. genuine overlap with a mainspring hazard triggers collision telemetry and resets Level 3', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    const payloads = [];
    game.onHazardCollision((payload) => {
      payloads.push(payload);
    });

    const [r1] = game.getActiveLevel().reflectors;
    const initialR1Angle = r1.angle;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });

    const level3 = game.getActiveLevel();
    const [h1] = level3.hazards;
    level3.gravityBody.x = h1.x + h1.speed * 0.05 * h1.direction;
    level3.gravityBody.y = h1.y;
    game.update(0.05);

    assert.equal(payloads.length, 1);
    assert.equal(payloads[0].levelId, 3);
    assert.equal(payloads[0].collision.collided, true);
    assert.equal(payloads[0].collision.firstHit.hazardId, h1.id);
    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getActiveLevel().reflectors[0].angle, initialR1Angle);
    assert.equal(game.getActiveLevel().escapements[0].state, 'entry-locked');

    game.destroy();
  });

  it('6. collision hitbox matches exact visual sprite radii and world coordinates', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    const level3 = game.getActiveLevel();
    const [hazard] = level3.hazards;
    const body = level3.gravityBody;
    const sumRadii = hazard.radius + body.radius;

    // Outside by 2px -> no collision
    body.x = hazard.x;
    body.y = hazard.y - (sumRadii + 2);
    assert.equal(checkMainspringCollision(body, hazard).collided, false);

    // Exact tangent contact -> touching only, no collision
    body.y = hazard.y - sumRadii;
    const tangent = checkMainspringCollision(body, hazard);
    assert.equal(tangent.collided, false);
    assert.equal(tangent.touching, true);

    // Inside by 1px -> genuine collision
    body.y = hazard.y - (sumRadii - 1);
    const hit = checkMainspringCollision(body, hazard);
    assert.equal(hit.collided, true);
    assert.ok(Math.abs(hit.penetration - 1) <= 1e-6);

    game.destroy();
  });

  it('7. collision detection tracks moved mainspring positions accurately', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    const level3 = game.getActiveLevel();
    const [hazard] = level3.hazards;
    const body = level3.gravityBody;
    const oldPos = { x: hazard.x, y: hazard.y };

    // Advance hazard smoothly along its track
    updateMainspringHazards([hazard], 0.5);
    const movedPos = { x: hazard.x, y: hazard.y };
    assert.ok(Math.hypot(movedPos.x - oldPos.x, movedPos.y - oldPos.y) > 10);

    // Old location no longer collides if separated
    if (Math.hypot(oldPos.x - movedPos.x, oldPos.y - movedPos.y) > hazard.radius + body.radius + 1) {
      body.x = oldPos.x;
      body.y = oldPos.y;
      assert.equal(checkMainspringCollision(body, hazard).collided, false);
    }

    // Current moved position collides accurately
    body.x = movedPos.x;
    body.y = movedPos.y;
    assert.equal(checkMainspringCollision(body, hazard).collided, true);

    game.destroy();
  });

  it('8. preserves existing Level 1 (hazard-free) and Level 2 collision behavior', () => {
    const h1 = createHarness();
    const game1 = initGame(h1.canvas, { target: h1.target, levelId: 1 });
    let l1Hits = 0;
    game1.onHazardCollision(() => {
      l1Hits += 1;
    });
    assert.equal(game1.getActiveLevel().hazards ?? undefined, undefined);
    simulateTime(game1, 1.5);
    assert.equal(l1Hits, 0);
    game1.destroy();

    const h2 = createHarness();
    const game2 = initGame(h2.canvas, {
      target: h2.target,
      levelId: 2,
      progression: createUnlockedProgression(2),
    });
    let l2Hits = 0;
    game2.onHazardCollision(() => {
      l2Hits += 1;
    });
    assert.equal(game2.getHazardCollision().collided, false);
    simulateTime(game2, 1.5);
    assert.equal(l2Hits, 0);

    const lvl2 = game2.getActiveLevel();
    const l2Hazard = lvl2.hazards[0];
    lvl2.gravityBody.x = l2Hazard.x + l2Hazard.speed * 0.05 * l2Hazard.direction;
    lvl2.gravityBody.y = l2Hazard.y;
    game2.update(0.05);
    assert.equal(l2Hits, 1);
    game2.destroy();
  });

  it('9. Level 3 restart still resets reflectors, selection, escapement, receiver, gravity, actions, hazards, and body', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedProgression(3),
    });

    const initialAngles = game.getActiveLevel().reflectors.map((r) => r.angle);
    const initialBody = {
      x: game.getActiveLevel().gravityBody.x,
      y: game.getActiveLevel().gravityBody.y,
    };

    const [r1] = game.getActiveLevel().reflectors;
    const [esc] = game.getActiveLevel().escapements;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    canvas.dispatch('mousedown', { button: 0, clientX: esc.x, clientY: esc.y });
    target.dispatch('mouseup', { button: 0 });
    simulateTime(game, 0.5);

    game.resetLevel();

    const reset = game.getActiveLevel();
    assert.deepStrictEqual(
      reset.reflectors.map((r) => r.angle),
      initialAngles
    );
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(reset.escapements[0].state, 'entry-locked');
    assert.equal(reset.receivers[0].illuminated, false);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.status, 'playing');
    assert.equal(reset.gravityBody.x, initialBody.x);
    assert.equal(reset.gravityBody.y, initialBody.y);
    assert.equal(reset.gravityBody.vx, 0);
    assert.equal(reset.gravityBody.vy, 0);

    game.destroy();
  });
});
