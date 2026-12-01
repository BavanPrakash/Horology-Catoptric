import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevelManager } from '../src/levels/index.js';
import { renderEnvironment, createScene } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';
import { initGame } from '../game.js';

function createMockCtxCanvas(width = 960, height = 600) {
  const calls = [];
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

  return {
    width,
    height,
    getContext: (type) => (type === '2d' ? ctx : null),
    _ctx: ctx,
    _calls: calls,
  };
}

describe('Level 1 configuration (level1.js)', () => {
  it('1. contains correct Level 1 metadata and canvas layout', () => {
    const level = createLevel1Config();

    assert.equal(level.id, 1);
    assert.equal(level.name, 'The First Reflection');
    assert.equal(level.difficulty, 'Beginner');
    assert.deepStrictEqual(level.canvas, { width: 960, height: 600 });
  });

  it('2. defines a valid sunlight source on the left side of the chamber', () => {
    const level = createLevel1Config();

    assert.ok(level.sunSource, 'expected sunSource');
    assert.ok(level.sunSource.x < level.canvas.width / 2, 'expected sunSource on left side');
    assert.equal(typeof level.sunSource.y, 'number');
    assert.ok(level.sunSource.direction);
  });

  it('3. defines exactly two distinct reflector nodes (center-left and center-right)', () => {
    const level = createLevel1Config();

    assert.ok(Array.isArray(level.reflectors));
    assert.equal(level.reflectors.length, 2);

    const [first, second] = level.reflectors;
    assert.notEqual(first.id, second.id);
    assert.ok(first.x < level.canvas.width / 2, 'expected first reflector near center-left');
    assert.ok(second.x > level.canvas.width / 2, 'expected second reflector near center-right');
    assert.notEqual(first.label, second.label);
  });

  it('4. defines one solar receiver positioned on the right side', () => {
    const level = createLevel1Config();

    assert.ok(Array.isArray(level.receivers));
    assert.equal(level.receivers.length, 1);
    assert.ok(level.receivers[0].x > level.canvas.width / 2, 'expected receiver on right side');
    assert.ok(level.receivers[0].radius > 0);
  });

  it('5. positions all gameplay and decorative objects within canvas and watch boundaries', () => {
    const level = createLevel1Config();
    const { width, height } = level.canvas;
    const { cx, cy, innerRadius } = level.chamber;

    const withinCanvasAndChamber = (x, y, margin = 0) => {
      assert.ok(x >= margin && x <= width - margin, `x=${x} out of canvas bounds`);
      assert.ok(y >= margin && y <= height - margin, `y=${y} out of canvas bounds`);
      const dist = Math.hypot(x - cx, y - cy);
      assert.ok(dist <= innerRadius - margin, `(${x},${y}) exceeds chamber radius`);
    };

    withinCanvasAndChamber(level.sunSource.x, level.sunSource.y, 10);
    for (const reflector of level.reflectors) {
      withinCanvasAndChamber(reflector.x, reflector.y, 10);
    }
    for (const receiver of level.receivers) {
      withinCanvasAndChamber(receiver.x, receiver.y, receiver.radius);
    }
    for (const obstacle of level.obstacles) {
      assert.ok(obstacle.x >= 0 && obstacle.x + obstacle.width <= width);
      assert.ok(obstacle.y >= 0 && obstacle.y + obstacle.height <= height);
    }
    for (const deco of level.decorativeObjects) {
      withinCanvasAndChamber(deco.x, deco.y, 4);
    }
  });

  it('6. defines valid descriptors for static mechanical obstacles', () => {
    const level = createLevel1Config();

    assert.ok(Array.isArray(level.obstacles) && level.obstacles.length >= 2);
    for (const obstacle of level.obstacles) {
      assert.equal(typeof obstacle.id, 'string');
      assert.ok(obstacle.id.length > 0);
      assert.equal(typeof obstacle.kind, 'string');
      assert.ok(Number.isFinite(obstacle.x) && Number.isFinite(obstacle.y));
      assert.ok(obstacle.width > 0 && obstacle.height > 0);
    }
  });
});

describe('Level Manager (levels/index.js) and rendering integration', () => {
  it('7. loads Level 1 configuration and rejects unimplemented future levels', () => {
    const manager = createLevelManager();
    const active = manager.loadLevel(1);

    assert.equal(active.id, 1);
    assert.equal(active.name, 'The First Reflection');
    assert.strictEqual(manager.getActiveLevel(), active);
    assert.deepStrictEqual(manager.getSupportedLevelIds(), [1]);
    assert.throws(() => manager.loadLevel(2), /level 2/i);
  });

  it('8. reset restores a clean initial Level 1 configuration', () => {
    const manager = createLevelManager();
    const active = manager.loadLevel(1);
    const originalAngle = active.reflectors[0].angle;

    active.reflectors[0].angle = 1.234;
    active.receivers[0].illuminated = true;

    const reset = manager.resetActiveLevel();
    assert.notStrictEqual(reset, active);
    assert.equal(reset.reflectors[0].angle, originalAngle);
    assert.equal(reset.receivers[0].illuminated, false);
    assert.strictEqual(manager.getActiveLevel(), reset);
  });

  it('9. renders Level 1 environment (title, difficulty, obstacles, reflectors, receiver) without breaking Phase 1-5 behavior', () => {
    const canvas = createMockCtxCanvas(960, 600);
    const scene = createScene(960, 600);
    const state = createInitialState();
    const level1 = createLevel1Config();

    const trace = renderEnvironment(canvas._ctx, 960, 600, state, 0.5, scene, null, null, level1);
    assert.ok(trace && trace.segments.length >= 1);

    const texts = canvas._calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text));

    assert.ok(texts.some((t) => t.toUpperCase().includes('THE FIRST REFLECTION')));
    assert.ok(texts.some((t) => t.toUpperCase().includes('BEGINNER')));

    // initGame integration check
    const game = initGame(createMockCtxCanvas(960, 600));
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.getActiveLevel().name, 'The First Reflection');
    game.state.actions = 4;
    const resetLevel = game.resetLevel();
    assert.equal(resetLevel.id, 1);
    assert.equal(game.state.actions, 0);
  });
});
