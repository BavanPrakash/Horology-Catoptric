import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMainspringCollision,
  checkMainspringCollisions,
  createMainspringHazard,
  resetMainspringHazard,
  updateMainspringHazard,
  updateMainspringHazards,
} from '../src/hazards/mainspring.js';
import { createScene, renderEnvironment } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';
import { createLevel1Config } from '../src/levels/level1.js';

function createMockCanvas(width = 960, height = 600) {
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
    translate: (...args) => calls.push(['translate', ...args]),
    rotate: (...args) => calls.push(['rotate', ...args]),
    save: () => {},
    restore: () => {},
    createRadialGradient: () => gradientStub,
    createLinearGradient: () => gradientStub,
  };

  return { width, height, _ctx: ctx, _calls: calls };
}

describe('mainspring hazard module (src/hazards/mainspring.js)', () => {
  it('1. creates initial mainspring state with valid defaults and boundaries', () => {
    const hazard = createMainspringHazard({
      id: 'ms-1',
      x: 400,
      y: 300,
      radius: 22,
      axis: 'horizontal',
      speed: 100,
      min: 340,
      max: 460,
      direction: 1,
    });

    assert.equal(hazard.id, 'ms-1');
    assert.equal(hazard.x, 400);
    assert.equal(hazard.y, 300);
    assert.equal(hazard.radius, 22);
    assert.equal(hazard.axis, 'horizontal');
    assert.equal(hazard.speed, 100);
    assert.equal(hazard.direction, 1);
    assert.equal(hazard.min, 340);
    assert.equal(hazard.max, 460);
    assert.equal(hazard.active, true);
  });

  it('2. supports multiple independent mainspring hazard instances', () => {
    const h1 = createMainspringHazard({
      id: 'ms-a',
      x: 350,
      y: 250,
      axis: 'horizontal',
      speed: 60,
      min: 300,
      max: 450,
    });
    const h2 = createMainspringHazard({
      id: 'ms-b',
      x: 520,
      y: 320,
      axis: 'vertical',
      speed: 120,
      min: 260,
      max: 400,
      direction: -1,
    });

    updateMainspringHazards([h1, h2], 0.5);

    assert.equal(h1.x, 380);
    assert.equal(h1.y, 250);
    assert.equal(h2.x, 520);
    assert.equal(h2.y, 260);
  });

  it('3 & 4. moves continuously along horizontal and vertical axes', () => {
    const horiz = createMainspringHazard({
      id: 'ms-h',
      x: 400,
      y: 280,
      axis: 'horizontal',
      speed: 80,
      min: 300,
      max: 500,
    });
    updateMainspringHazard(horiz, 0.25);
    assert.equal(horiz.x, 420);
    assert.equal(horiz.y, 280);

    const vert = createMainspringHazard({
      id: 'ms-v',
      x: 400,
      y: 280,
      axis: 'vertical',
      speed: 80,
      min: 200,
      max: 400,
    });
    updateMainspringHazard(vert, 0.25);
    assert.equal(vert.x, 400);
    assert.equal(vert.y, 300);
  });

  it('5. produces frame-rate-independent movement across varying delta times', () => {
    const singleStep = createMainspringHazard({
      id: 'ms-single',
      x: 400,
      y: 300,
      axis: 'horizontal',
      speed: 100,
      min: 350,
      max: 450,
    });
    const multiStep = createMainspringHazard({
      id: 'ms-multi',
      x: 400,
      y: 300,
      axis: 'horizontal',
      speed: 100,
      min: 350,
      max: 450,
    });

    updateMainspringHazard(singleStep, 0.75);
    for (let i = 0; i < 15; i += 1) {
      updateMainspringHazard(multiStep, 0.05);
    }

    assert.ok(Math.abs(singleStep.x - multiStep.x) < 1e-9);
    assert.equal(singleStep.direction, multiStep.direction);
  });

  it('6 & 7. reverses direction at boundaries and stays strictly within [min, max]', () => {
    const hazard = createMainspringHazard({
      id: 'ms-bounce',
      x: 440,
      y: 300,
      axis: 'horizontal',
      speed: 100,
      min: 380,
      max: 460,
      direction: 1,
    });

    // Moves +20 to max (460) and rebounds -30 to 430 with direction -1
    updateMainspringHazard(hazard, 0.5);
    assert.equal(hazard.x, 430);
    assert.equal(hazard.direction, -1);

    // Moves past min (380) and rebounds back inside [380, 460]
    updateMainspringHazard(hazard, 0.8);
    assert.equal(hazard.x, 410);
    assert.equal(hazard.direction, 1);

    // Extreme delta time stays bounded and does not freeze or produce NaN
    updateMainspringHazard(hazard, 100);
    assert.ok(hazard.x >= hazard.min && hazard.x <= hazard.max);
    assert.ok(Number.isFinite(hazard.x));
  });

  it('8. reset restores initial position, direction, and active state', () => {
    const hazard = createMainspringHazard({
      id: 'ms-reset',
      x: 420,
      y: 310,
      axis: 'vertical',
      speed: 90,
      min: 250,
      max: 370,
      direction: 1,
    });

    updateMainspringHazard(hazard, 1.0);
    hazard.active = false;
    assert.notEqual(hazard.y, 310);

    resetMainspringHazard(hazard);
    assert.equal(hazard.x, 420);
    assert.equal(hazard.y, 310);
    assert.equal(hazard.direction, 1);
    assert.equal(hazard.active, true);
  });
});

describe('mainspring collision detection and Canvas rendering', () => {
  it('9, 10, 11. detects overlap, ignores separated objects, and handles edge-touching consistently', () => {
    const hazard = createMainspringHazard({
      id: 'ms-col',
      x: 500,
      y: 300,
      radius: 20,
    });

    // 9. Overlapping circle collider
    const overlap = checkMainspringCollision({ x: 525, y: 300, radius: 15 }, hazard);
    assert.equal(overlap.collided, true);
    assert.equal(overlap.touching, false);
    assert.ok(overlap.penetration > 0);
    assert.equal(overlap.hazardId, 'ms-col');

    // 10. Separated circle collider
    const separated = checkMainspringCollision({ x: 560, y: 300, radius: 15 }, hazard);
    assert.equal(separated.collided, false);
    assert.equal(separated.touching, false);
    assert.equal(separated.penetration, 0);

    // 11. Exact edge-touching (distance 35 === 20 + 15) -> touching: true, collided: false
    const touching = checkMainspringCollision({ x: 535, y: 300, radius: 15 }, hazard);
    assert.equal(touching.collided, false);
    assert.equal(touching.touching, true);
    assert.equal(touching.penetration, 0);

    // Multi-hazard check & rectangular collider support
    const summary = checkMainspringCollisions(
      { x: 485, y: 285, width: 20, height: 20 },
      [hazard]
    );
    assert.equal(summary.collided, true);
    assert.equal(summary.hits.length, 1);
    assert.equal(summary.firstHit.hazardId, 'ms-col');
  });

  it('12 & 13. renders mainspring hazards onto Canvas without altering Level 1 hazard-free state', () => {
    const canvas = createMockCanvas(960, 600);
    const scene = createScene(960, 600);
    const state = createInitialState();

    // Level 1 must remain hazard-free
    const level1 = createLevel1Config();
    assert.equal(level1.hazards ?? undefined, undefined);
    assert.deepStrictEqual(state.hazards, []);

    state.hazards.push(
      createMainspringHazard({
        id: 'ms-render',
        x: 480,
        y: 320,
        radius: 22,
        axis: 'horizontal',
        min: 420,
        max: 540,
      })
    );

    const beforeBaseline = createMockCanvas(960, 600);
    renderEnvironment(beforeBaseline._ctx, 960, 600, createInitialState(), 0.5, scene, null, null, level1);
    renderEnvironment(canvas._ctx, 960, 600, state, 0.5, scene, null, null, level1);

    // Rendering with a mainspring hazard performs additional coil/rail drawing calls
    assert.ok(canvas._calls.length > beforeBaseline._calls.length);
  });
});
