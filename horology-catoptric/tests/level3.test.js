import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevel3Config } from '../src/levels/level3.js';
import { createLevelManager } from '../src/levels/index.js';
import { renderEnvironment, createScene } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';
import { toggleEscapement } from '../src/mechanisms/escapement.js';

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

describe('Level 3 configuration (src/levels/level3.js)', () => {
  it('1. contains correct Level 3 metadata ("The Broken Escapement") and multi-reflector setup', () => {
    const level3 = createLevel3Config();

    assert.equal(level3.id, 3);
    assert.equal(level3.name, 'The Broken Escapement');
    assert.equal(level3.difficulty, 'Advanced');
    assert.deepStrictEqual(level3.canvas, { width: 960, height: 600 });
    assert.ok(level3.sunSource);
    assert.ok(Array.isArray(level3.reflectors) && level3.reflectors.length >= 4);
    assert.ok(Array.isArray(level3.escapements) && level3.escapements.length >= 1);
    assert.equal(level3.escapements[0].state, 'entry-locked');
    assert.ok(Array.isArray(level3.receivers) && level3.receivers.length === 1);
    assert.ok(Array.isArray(level3.obstacles) && level3.obstacles.length >= 2);
  });

  it('2. places all Level 3 elements within canvas and pocketwatch chamber bounds', () => {
    const level3 = createLevel3Config();
    const { width, height } = level3.canvas;
    const { cx, cy, innerRadius } = level3.chamber;

    const withinChamber = (x, y, margin = 0) => {
      assert.ok(x >= margin && x <= width - margin, `x=${x} out of canvas bounds`);
      assert.ok(y >= margin && y <= height - margin, `y=${y} out of canvas bounds`);
      assert.ok(Math.hypot(x - cx, y - cy) <= innerRadius - margin, `(${x},${y}) exceeds chamber radius`);
    };

    withinChamber(level3.sunSource.x, level3.sunSource.y, 10);
    for (const r of level3.reflectors) withinChamber(r.x, r.y, 10);
    for (const esc of level3.escapements) withinChamber(esc.x, esc.y, 10);
    for (const rec of level3.receivers) withinChamber(rec.x, rec.y, rec.radius);
    if (level3.gravityBody) {
      withinChamber(level3.gravityBody.x, level3.gravityBody.y, level3.gravityBody.radius);
    }
  });

  it('3. registers Level 3 in Level Manager, preserves Levels 1–2, and renders escapement cleanly', () => {
    const manager = createLevelManager();
    assert.deepStrictEqual(manager.getSupportedLevelIds(), [1, 2, 3, 4]);
    assert.throws(() => manager.loadLevel(5), /level 5/i);

    const level3 = manager.loadLevel(3);
    assert.equal(level3.id, 3);
    assert.equal(level3.name, 'The Broken Escapement');

    toggleEscapement(level3.escapements[0]);
    level3.reflectors[0].angle += 0.3;
    const reset = manager.resetActiveLevel();
    assert.equal(reset.escapements[0].state, 'entry-locked');
    assert.notEqual(reset.reflectors[0].angle, level3.reflectors[0].angle);

    // Ensure Levels 1 & 2 remain unchanged
    const level1 = createLevel1Config();
    const level2 = createLevel2Config();
    assert.equal(level1.name, 'The First Reflection');
    assert.equal(level1.reflectors.length, 2);
    assert.equal(level2.name, 'The Slipping Mainspring');
    assert.equal(level2.reflectors.length, 3);

    // Smoke-test renderEnvironment with Level 3
    const { width, height, ctx } = createMockCanvas();
    const state = createInitialState();
    state.currentLevel = 3;
    const trace = renderEnvironment(ctx, width, height, state, 0, createScene(width, height), null, null, reset);
    assert.ok(trace && Array.isArray(trace.segments));
  });
});
