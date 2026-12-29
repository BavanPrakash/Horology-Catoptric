import { describe, expect, it } from 'vitest';
import {
  add,
  clamp,
  cross,
  distance,
  dot,
  fromAngle,
  length,
  normalize,
  reflect,
  rotate,
  sub,
} from '@/math/vec2.js';

describe('vec2 math utilities', () => {
  it('performs basic addition, subtraction, and length', () => {
    expect(add({ x: 2, y: 3 }, { x: 4, y: -1 })).toEqual({ x: 6, y: 2 });
    expect(sub({ x: 5, y: 2 }, { x: 1, y: 6 })).toEqual({ x: 4, y: -4 });
    expect(length({ x: 3, y: 4 })).toBeCloseTo(5);
    expect(distance({ x: 0, y: 0 }, { x: 6, y: 8 })).toBeCloseTo(10);
  });

  it('normalizes vectors safely including zero vector', () => {
    const unit = normalize({ x: 0, y: 5 });
    expect(unit.x).toBeCloseTo(0);
    expect(unit.y).toBeCloseTo(1);
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('computes dot product, cross product, rotation, and clamp', () => {
    expect(dot({ x: 1, y: 0 }, { x: 0, y: 1 })).toBe(0);
    expect(cross({ x: 1, y: 0 }, { x: 0, y: 1 })).toBe(1);
    const rotated = rotate({ x: 1, y: 0 }, Math.PI / 2);
    expect(rotated.x).toBeCloseTo(0);
    expect(rotated.y).toBeCloseTo(1);
    expect(fromAngle(0)).toEqual({ x: 1, y: 0 });
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-3, 0, 10)).toBe(0);
  });

  it('reflects rays accurately across surface normals', () => {
    // Incoming right (1, 0) hitting a 45° mirror with normal (-√2/2, -√2/2) reflects straight up (0, -1).
    const normal = normalize({ x: -1, y: -1 });
    const reflected = reflect({ x: 1, y: 0 }, normal);
    expect(reflected.x).toBeCloseTo(0);
    expect(reflected.y).toBeCloseTo(-1);

    // Incoming down (0, 1) hitting a horizontal mirror bounces straight up (0, -1).
    const bounce = reflect({ x: 0, y: 1 }, { x: 0, y: -1 });
    expect(bounce.x).toBeCloseTo(0);
    expect(bounce.y).toBeCloseTo(-1);
  });
});
