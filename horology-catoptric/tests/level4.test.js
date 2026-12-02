import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevel3Config } from '../src/levels/level3.js';
import { createLevel4Config } from '../src/levels/level4.js';
import { createLevelManager } from '../src/levels/index.js';
import { checkMainspringCollisions } from '../src/hazards/mainspring.js';
import { renderEnvironment, createScene } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';

function createMockCanvas(width = 960, height = 600) {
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

  return { width, height, ctx, calls };
}

describe('Phase 15 – Level 4 configuration ("The Gravity Clock")', () => {
  it('1. contains correct Level 4 metadata, gravityConfig, reflectors, receiver, obstacles, and hazards', () => {
    const level4 = createLevel4Config();

    assert.equal(level4.id, 4);
    assert.equal(level4.name, 'The Gravity Clock');
    assert.equal(level4.difficulty, 'Expert');
    assert.deepStrictEqual(level4.canvas, { width: 960, height: 600 });
    assert.ok(level4.gravityConfig && level4.gravityConfig.enabled);
    assert.ok(level4.gravityBody);
    assert.ok(level4.sunSource);
    assert.ok(Array.isArray(level4.reflectors) && level4.reflectors.length >= 4);
    assert.ok(Array.isArray(level4.receivers) && level4.receivers.length === 1);
    assert.ok(Array.isArray(level4.obstacles) && level4.obstacles.length >= 3);
    assert.ok(Array.isArray(level4.hazards) && level4.hazards.length >= 2);

    // Must not spawn colliding with any mainspring hazard
    assert.equal(checkMainspringCollisions(level4.gravityBody, level4.hazards).collided, false);
  });

  it('2. places all Level 4 gameplay objects cleanly within canvas and pocketwatch chamber bounds', () => {
    const level4 = createLevel4Config();
    const { width, height } = level4.canvas;
    const { cx, cy, innerRadius } = level4.chamber;

    const withinChamber = (x, y, margin = 0) => {
      assert.ok(x >= margin && x <= width - margin, `x=${x} out of canvas bounds`);
      assert.ok(y >= margin && y <= height - margin, `y=${y} out of canvas bounds`);
      assert.ok(Math.hypot(x - cx, y - cy) <= innerRadius - margin, `(${x},${y}) exceeds chamber radius`);
    };

    withinChamber(level4.sunSource.x, level4.sunSource.y, 10);
    withinChamber(level4.gravityBody.x, level4.gravityBody.y, level4.gravityBody.radius);
    for (const r of level4.reflectors) withinChamber(r.x, r.y, 10);
    for (const rec of level4.receivers) withinChamber(rec.x, rec.y, rec.radius);
    for (const h of level4.hazards) {
      if (h.axis === 'horizontal') {
        withinChamber(h.min, h.y, h.radius);
        withinChamber(h.max, h.y, h.radius);
      } else {
        withinChamber(h.x, h.min, h.radius);
        withinChamber(h.x, h.max, h.radius);
      }
    }
    for (const obs of level4.obstacles) {
      withinChamber(obs.x, obs.y, 0);
      withinChamber(obs.x + obs.width, obs.y + obs.height, 0);
    }
  });

  it('16. registers Level 4 cleanly in Level Manager and preserves Levels 1–3', () => {
    const manager = createLevelManager();
    assert.deepStrictEqual(manager.getSupportedLevelIds(), [1, 2, 3, 4]);
    assert.throws(() => manager.loadLevel(5), /level 5/i);

    const level4 = manager.loadLevel(4);
    assert.equal(level4.id, 4);
    assert.equal(level4.name, 'The Gravity Clock');

    // Render smoke test
    const { width, height, ctx } = createMockCanvas();
    const state = createInitialState();
    state.currentLevel = 4;
    const trace = renderEnvironment(ctx, width, height, state, 0, createScene(width, height), null, null, level4);
    assert.ok(trace && Array.isArray(trace.segments));

    // Levels 1–3 unaffected
    assert.equal(createLevel1Config().reflectors.length, 2);
    assert.equal(createLevel2Config().reflectors.length, 3);
    assert.equal(createLevel3Config().reflectors.length, 4);
  });
});
