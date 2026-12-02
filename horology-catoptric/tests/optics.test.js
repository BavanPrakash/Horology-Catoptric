import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  dot,
  intersectRayCircle,
  intersectRaySegment,
  normalizeVec,
  reflectVector,
  vecLength,
} from '../src/physics.js';
import { createReflector, getReflectorEndpoints } from '../src/reflectors.js';
import { applyReceiverIllumination, createReceiver } from '../src/receivers.js';
import { createSunSource, traceSunbeam } from '../src/light.js';

function assertVecNear(actual, expected, eps = 1e-6) {
  assert.ok(actual && typeof actual.x === 'number' && typeof actual.y === 'number', 'expected 2D vector');
  assert.ok(
    Math.abs(actual.x - expected.x) <= eps && Math.abs(actual.y - expected.y) <= eps,
    `expected (${expected.x}, ${expected.y}), got (${actual.x}, ${actual.y})`
  );
}

describe('vector reflection and math (physics.js)', () => {
  it('1. performs basic vector reflection against a surface normal', () => {
    const incident = { x: 1, y: 1 };
    const normal = { x: 0, y: -1 };
    const reflected = reflectVector(incident, normal);

    const invSqrt2 = Math.SQRT1_2;
    assertVecNear(reflected, { x: invSqrt2, y: -invSqrt2 });
    assert.ok(Math.abs(vecLength(reflected) - 1) <= 1e-9);
    assert.ok(Math.abs(dot({ x: 1, y: 0 }, { x: 0, y: 1 })) <= 1e-9);
  });

  it('2. reflects an incoming horizontal beam at 45 degrees into a vertical upward beam', () => {
    // Reflector oriented at -45 deg (normal pointing up-left: (-sqrt2/2, -sqrt2/2))
    const incident = { x: 1, y: 0 };
    const normal = normalizeVec({ x: -1, y: -1 });
    const reflected = reflectVector(incident, normal);

    assertVecNear(reflected, { x: 0, y: -1 });
  });

  it('3. reflects an incoming beam at 90 degrees (perpendicular surface) directly backward', () => {
    const incident = { x: 1, y: 0 };
    const normal = { x: -1, y: 0 };
    const reflected = reflectVector(incident, normal);

    assertVecNear(reflected, { x: -1, y: 0 });
  });

  it('9. handles invalid or zero-length vectors safely by throwing descriptive errors', () => {
    assert.throws(() => normalizeVec({ x: 0, y: 0 }), /zero|invalid/i);
    assert.throws(() => normalizeVec(null), /zero|invalid/i);
    assert.throws(() => normalizeVec({ x: Number.NaN, y: 1 }), /zero|invalid/i);
    assert.throws(() => reflectVector({ x: 0, y: 0 }, { x: 0, y: -1 }), /zero|invalid/i);
    assert.throws(() => reflectVector({ x: 1, y: 0 }, { x: 0, y: 0 }), /zero|invalid/i);
  });

  it('computes ray-segment and ray-circle intersections accurately', () => {
    const segHit = intersectRaySegment(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 50, y: -20 },
      { x: 50, y: 20 }
    );
    assert.ok(segHit);
    assertVecNear(segHit.point, { x: 50, y: 0 });
    assertVecNear(segHit.normal, { x: -1, y: 0 });

    const circleHit = intersectRayCircle(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 100, y: 0 },
      15
    );
    assert.ok(circleHit);
    assertVecNear(circleHit.point, { x: 85, y: 0 });
  });
});

describe('sunbeam raycasting, reflectors, and receivers', () => {
  it('4. detects beam intersection with a reflector and records reflection point', () => {
    const mirror = createReflector({
      id: 'm1',
      x: 100,
      y: 0,
      angle: Math.PI / 4, // 45 deg tilted surface
      length: 80,
    });

    const endpoints = getReflectorEndpoints(mirror);
    assert.ok(endpoints.a && endpoints.b);

    const trace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 500,
      reflectors: [mirror],
      receivers: [],
    });

    assert.equal(trace.reflectionCount, 1);
    assert.equal(trace.segments.length, 2);
    assertVecNear(trace.segments[0].end, { x: 100, y: 0 }, 1e-3);
    assertVecNear(trace.reflectionPoints[0], { x: 100, y: 0 }, 1e-3);
    // Incoming (1, 0) hitting 45-deg mirror reflects straight down (0, 1)
    assertVecNear(trace.segments[1].end, { x: 100, y: 400 }, 1e-3);
  });

  it('5. continues past reflectors when the beam misses them', () => {
    const mirror = createReflector({
      id: 'm-miss',
      x: 100,
      y: 120,
      angle: 0,
      length: 60,
    });

    const trace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 300,
      reflectors: [mirror],
      receivers: [],
    });

    assert.equal(trace.reflectionCount, 0);
    assert.equal(trace.segments.length, 1);
    assertVecNear(trace.segments[0].end, { x: 300, y: 0 });
    assert.equal(trace.terminatedBy, 'maxLength');
  });

  it('6. supports multiple consecutive reflections and prevents infinite loops with maxReflections', () => {
    // Two parallel vertical mirrors facing each other at x=100 and x=200
    const leftMirror = createReflector({
      id: 'm-left',
      x: 100,
      y: 0,
      angle: Math.PI / 2,
      length: 120,
    });
    const rightMirror = createReflector({
      id: 'm-right',
      x: 200,
      y: 0,
      angle: Math.PI / 2,
      length: 120,
    });

    const trace = traceSunbeam({
      origin: { x: 150, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 5000,
      maxReflections: 4,
      reflectors: [leftMirror, rightMirror],
      receivers: [],
    });

    assert.equal(trace.reflectionCount, 4);
    assert.equal(trace.segments.length, 5);
    assert.equal(trace.terminatedBy, 'maxReflections');

    // Consecutive non-parallel bounce test: two 45-deg mirrors forming a Z-path
    const m1 = createReflector({ id: 'z1', x: 100, y: 0, angle: Math.PI / 4, length: 80 });
    const m2 = createReflector({ id: 'z2', x: 100, y: 120, angle: Math.PI / 4, length: 80 });
    const zTrace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 500,
      reflectors: [m1, m2],
      receivers: [],
    });

    assert.equal(zTrace.reflectionCount, 2);
    assertVecNear(zTrace.reflectionPoints[0], { x: 100, y: 0 }, 1e-3);
    assertVecNear(zTrace.reflectionPoints[1], { x: 100, y: 120 }, 1e-3);
    assertVecNear(zTrace.segments[2].end, { x: 380, y: 120 }, 1e-3);
  });

  it('7. terminates beam accurately at configured maximum distance', () => {
    const source = createSunSource({
      x: 10,
      y: 20,
      direction: { x: 3, y: 4 },
      maxLength: 250,
      intensity: 0.85,
    });

    const trace = traceSunbeam({
      origin: { x: source.x, y: source.y },
      direction: source.direction,
      maxLength: source.maxLength,
      intensity: source.intensity,
      reflectors: [],
      receivers: [],
    });

    assert.equal(trace.terminatedBy, 'maxLength');
    assert.ok(Math.abs(trace.totalLength - 250) <= 1e-6);
    assertVecNear(trace.segments[0].end, { x: 10 + 150, y: 20 + 200 });
    assert.equal(trace.segments[0].intensity, 0.85);
  });

  it('8. detects solar receiver illumination along reflected beam path and updates illumination state', () => {
    const mirror = createReflector({
      id: 'm1',
      x: 100,
      y: 0,
      angle: Math.PI / 4,
      length: 80,
    });
    const receiverHit = createReceiver({
      id: 'r-hit',
      x: 100,
      y: 160,
      radius: 20,
    });
    const receiverMiss = createReceiver({
      id: 'r-miss',
      x: 300,
      y: 300,
      radius: 20,
    });

    const trace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 600,
      reflectors: [mirror],
      receivers: [receiverHit, receiverMiss],
    });

    assert.deepStrictEqual(trace.illuminatedReceiverIds, ['r-hit']);
    assert.equal(trace.terminatedBy, 'receiver');
    // Hits circle perimeter at y = 160 - 20 = 140
    assertVecNear(trace.segments[1].end, { x: 100, y: 140 }, 1e-3);

    applyReceiverIllumination([receiverHit, receiverMiss], trace.illuminatedReceiverIds);
    assert.equal(receiverHit.illuminated, true);
    assert.equal(receiverMiss.illuminated, false);
  });

  it('10. blocks beam at active opaque occluders and ignores inactive occluders', () => {
    const mirror = createReflector({
      id: 'occ-m1',
      x: 100,
      y: 0,
      angle: Math.PI / 4,
      length: 80,
    });
    const receiver = createReceiver({
      id: 'occ-r1',
      x: 100,
      y: 200,
      radius: 20,
    });
    const blocker = {
      id: 'occ-arm-1',
      a: { x: 60, y: 110 },
      b: { x: 140, y: 110 },
      active: true,
    };

    const blockedTrace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 600,
      reflectors: [mirror],
      receivers: [receiver],
      occluders: [blocker],
    });

    assert.equal(blockedTrace.terminatedBy, 'occluder');
    assert.deepStrictEqual(blockedTrace.illuminatedReceiverIds, []);
    assert.equal(blockedTrace.segments.length, 2);
    assert.equal(blockedTrace.segments[1].hitType, 'occluder');
    assert.equal(blockedTrace.segments[1].targetId, 'occ-arm-1');
    assertVecNear(blockedTrace.segments[1].end, { x: 100, y: 110 }, 1e-3);

    blocker.active = false;
    const clearTrace = traceSunbeam({
      origin: { x: 0, y: 0 },
      direction: { x: 1, y: 0 },
      maxLength: 600,
      reflectors: [mirror],
      receivers: [receiver],
      occluders: [blocker],
    });

    assert.equal(clearTrace.terminatedBy, 'receiver');
    assert.deepStrictEqual(clearTrace.illuminatedReceiverIds, ['occ-r1']);
  });
});
