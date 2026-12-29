import { describe, expect, it } from 'vitest';
import {
  resolveCircleBounds,
  resolveCircleCircle,
  resolveCircleSegment,
  resolvePlayerCollisions,
} from '@/math/collision.js';

describe('collision math & environmental boundaries', () => {
  const bounds = { minX: 40, minY: 40, maxX: 1240, maxY: 680 };

  it('clamps circles strictly inside all four environmental edges', () => {
    const left = resolveCircleBounds(10, 300, 18, bounds);
    expect(left.hit).toBe(true);
    expect(left.x).toBe(58);
    expect(left.normal.x).toBe(1);

    const right = resolveCircleBounds(1270, 300, 18, bounds);
    expect(right.hit).toBe(true);
    expect(right.x).toBe(1222);
    expect(right.normal.x).toBe(-1);

    const top = resolveCircleBounds(300, 12, 18, bounds);
    expect(top.hit).toBe(true);
    expect(top.y).toBe(58);
    expect(top.normal.y).toBe(1);

    const bottom = resolveCircleBounds(300, 710, 18, bounds);
    expect(bottom.hit).toBe(true);
    expect(bottom.y).toBe(662);
    expect(bottom.normal.y).toBe(-1);
  });

  it('pushes overlapping circles apart cleanly including exact overlap', () => {
    const res = resolveCircleCircle(105, 100, 18, 100, 100, 20);
    expect(res.hit).toBe(true);
    expect(res.x).toBeCloseTo(138);
    expect(res.y).toBeCloseTo(100);

    const exact = resolveCircleCircle(100, 100, 18, 100, 100, 20);
    expect(exact.hit).toBe(true);
    expect(Math.hypot(exact.x - 100, exact.y - 100)).toBeCloseTo(38);
  });

  it('resolves capsule segment collisions smoothly along walls and rounded caps', () => {
    const p1 = { x: 600, y: 200 };
    const p2 = { x: 600, y: 500 };

    const side = resolveCircleSegment(585, 350, 18, p1, p2, 11);
    expect(side.hit).toBe(true);
    expect(side.x).toBeCloseTo(571);
    expect(side.y).toBeCloseTo(350);
    expect(side.normal.x).toBeCloseTo(-1);

    const cap = resolveCircleSegment(600, 185, 18, p1, p2, 11);
    expect(cap.hit).toBe(true);
    expect(cap.y).toBeCloseTo(171);
  });

  it('resolves combined wall + boundary corner wedges without escaping bounds', () => {
    const res = resolvePlayerCollisions({
      x: 42,
      y: 42,
      radius: 18,
      bounds,
      walls: [{ p1: { x: 60, y: 40 }, p2: { x: 60, y: 200 }, thickness: 22 }],
      circles: [{ x: 100, y: 100, radius: 30 }],
    });
    expect(res.collided).toBe(true);
    expect(res.x).toBeGreaterThanOrEqual(bounds.minX + 18);
    expect(res.y).toBeGreaterThanOrEqual(bounds.minY + 18);
  });
});
