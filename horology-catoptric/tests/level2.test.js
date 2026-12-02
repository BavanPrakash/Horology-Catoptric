import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevelManager } from '../src/levels/index.js';
import { checkMainspringCollisions } from '../src/hazards/mainspring.js';
import { createScene, renderEnvironment } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';
import { createProgressionManager } from '../src/progression.js';
import { initGame } from '../game.js';

function createUnlockedLevel2Progression() {
  const progression = createProgressionManager({ storage: null });
  progression.completeLevel(1);
  return progression;
}

function createLevel2Harness() {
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

describe('Level 2 configuration (src/levels/level2.js)', () => {
  it('1. contains correct Level 2 metadata ("The Slipping Mainspring") and optical setup', () => {
    const level2 = createLevel2Config();

    assert.equal(level2.id, 2);
    assert.equal(level2.name, 'The Slipping Mainspring');
    assert.equal(level2.difficulty, 'Intermediate');
    assert.deepStrictEqual(level2.canvas, { width: 960, height: 600 });
    assert.ok(level2.sunSource);
    assert.ok(Array.isArray(level2.reflectors) && level2.reflectors.length >= 3);
    assert.ok(Array.isArray(level2.receivers) && level2.receivers.length >= 1);
    assert.ok(Array.isArray(level2.obstacles) && level2.obstacles.length >= 2);
  });

  it('2 & 3. keeps all Level 2 objects within canvas/chamber boundaries and configures moving mainspring hazards', () => {
    const level2 = createLevel2Config();
    const { width, height } = level2.canvas;
    const { cx, cy, innerRadius } = level2.chamber;

    const withinChamber = (x, y, margin = 0) => {
      assert.ok(x >= margin && x <= width - margin, `x=${x} out of canvas`);
      assert.ok(y >= margin && y <= height - margin, `y=${y} out of canvas`);
      assert.ok(Math.hypot(x - cx, y - cy) <= innerRadius - margin, `(${x},${y}) out of chamber`);
    };

    withinChamber(level2.sunSource.x, level2.sunSource.y, 10);
    for (const r of level2.reflectors) withinChamber(r.x, r.y, 10);
    for (const rec of level2.receivers) withinChamber(rec.x, rec.y, rec.radius);

    assert.ok(Array.isArray(level2.hazards) && level2.hazards.length >= 2);
    for (const hazard of level2.hazards) {
      assert.ok(hazard.speed > 0);
      assert.ok(hazard.min < hazard.max);
      if (hazard.axis === 'horizontal') {
        withinChamber(hazard.min, hazard.y, hazard.radius);
        withinChamber(hazard.max, hazard.y, hazard.radius);
      } else {
        withinChamber(hazard.x, hazard.min, hazard.radius);
        withinChamber(hazard.x, hazard.max, hazard.radius);
      }
    }
  });

  it('5. leaves Level 1 configuration completely unchanged and hazard-free', () => {
    const level1 = createLevel1Config();
    assert.equal(level1.id, 1);
    assert.equal(level1.name, 'The First Reflection');
    assert.equal(level1.reflectors.length, 2);
    assert.equal(level1.hazards ?? undefined, undefined);
  });
});

describe('Level Manager and Level 2 gameplay systems (Phase 10)', () => {
  it('4 & 6. loads Level 2 through Level Manager, rejects unimplemented levels (5+), and resets Level 2 cleanly', () => {
    const manager = createLevelManager();
    assert.ok(manager.getSupportedLevelIds().includes(1));
    assert.ok(manager.getSupportedLevelIds().includes(2));

    const level2 = manager.loadLevel(2);
    assert.equal(level2.id, 2);
    assert.equal(level2.name, 'The Slipping Mainspring');
    assert.throws(() => manager.loadLevel(5), /level 5/i);

    const initialHazardX = level2.hazards[0].x;
    const initialMirrorAngle = level2.reflectors[0].angle;
    level2.hazards[0].x += 25;
    level2.reflectors[0].angle += 0.4;

    const reset = manager.resetActiveLevel();
    assert.equal(reset.id, 2);
    assert.equal(reset.hazards[0].x, initialHazardX);
    assert.equal(reset.reflectors[0].angle, initialMirrorAngle);
  });

  it('7, 8, 9. starts gravity DOWN, rotates after 5 actions, and drives gravity movement in all 4 directions', () => {
    const { target, canvas } = createLevel2Harness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });

    assert.equal(game.state.currentLevel, 2);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');

    const [r1] = game.getActiveLevel().reflectors;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });

    const body = game.getActiveLevel().gravityBody;
    assert.ok(body, 'expected Level 2 gravityBody');

    const startY = body.y;
    game.update(0.2);
    assert.ok(body.y > startY, 'DOWN gravity should move body downward (+Y)');

    // 5 actions -> LEFT (-X)
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.getGravityState().name, 'LEFT');
    body.vx = 0;
    body.vy = 0;
    const beforeLeftX = body.x;
    game.update(0.2);
    assert.ok(body.x < beforeLeftX, 'LEFT gravity should move body leftward (-X)');

    // +5 actions (10 total) -> UP (-Y)
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
      target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    }
    assert.equal(game.getGravityState().name, 'UP');
    body.vx = 0;
    body.vy = 0;
    const beforeUpY = body.y;
    game.update(0.2);
    assert.ok(body.y < beforeUpY, 'UP gravity should move body upward (-Y)');

    // +5 actions (15 total) -> RIGHT (+X)
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.getGravityState().name, 'RIGHT');
    body.vx = 0;
    body.vy = 0;
    const beforeRightX = body.x;
    game.update(0.2);
    assert.ok(body.x > beforeRightX, 'RIGHT gravity should move body rightward (+X)');

    // +5 actions (20 total) -> returns to DOWN
    for (let i = 0; i < 5; i += 1) {
      target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
      target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    }
    assert.equal(game.getGravityState().name, 'DOWN');

    game.destroy();
  });

  it('10, 11, 12. updates Level 2 mainsprings, detects collisions, and renders Level 2 environment', () => {
    const { target, canvas, calls } = createLevel2Harness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel2Progression(),
    });
    const level2 = game.getActiveLevel();
    const [h1, h2] = level2.hazards;

    const initialH1X = h1.x;
    const initialH2Y = h2.y;
    game.update(0.25);

    assert.notEqual(h1.x, initialH1X);
    assert.notEqual(h2.y, initialH2Y);
    assert.ok(h1.x >= h1.min && h1.x <= h1.max);
    assert.ok(h2.y >= h2.min && h2.y <= h2.max);

    // Collision detection with Level 2 mainspring hazard
    level2.gravityBody.x = h1.x;
    level2.gravityBody.y = h1.y;
    const collision = checkMainspringCollisions(level2.gravityBody, level2.hazards);
    assert.equal(collision.collided, true);
    assert.equal(game.getHazardCollision().collided, true);

    // Level 2 rendering check
    calls.length = 0;
    renderEnvironment(
      canvas.getContext('2d'),
      960,
      600,
      createInitialState(),
      0.25,
      createScene(960, 600),
      null,
      null,
      level2
    );
    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('THE SLIPPING MAINSPRING')));
    assert.ok(texts.some((t) => t.includes('INTERMEDIATE')));

    game.destroy();
  });
});
