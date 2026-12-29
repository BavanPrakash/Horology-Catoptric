import { describe, expect, it } from 'vitest';
import {
  intersectRayCircle,
  intersectRaySegment,
  normalizeAngle,
  pointToSegmentDistance,
  segmentEndpoints,
} from '@/math/geometry.js';

describe('geometry helpers', () => {
  it('intersects a ray with a finite segment and opposes incoming direction with normal', () => {
    const hit = intersectRaySegment(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 100, y: -50 },
      { x: 100, y: 50 }
    );
    expect(hit).not.toBeNull();
    expect(hit.t).toBeCloseTo(100);
    expect(hit.point.x).toBeCloseTo(100);
    expect(hit.point.y).toBeCloseTo(0);
    expect(hit.normal.x).toBeCloseTo(-1);
    expect(hit.normal.y).toBeCloseTo(0);
  });

  it('returns null for parallel or behind-ray segments', () => {
    expect(
      intersectRaySegment(
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: -10, y: -5 },
        { x: -10, y: 5 }
      )
    ).toBeNull();

    expect(
      intersectRaySegment(
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 10, y: 20 },
        { x: 50, y: 20 }
      )
    ).toBeNull();
  });

  it('intersects a ray with a circle', () => {
    const hit = intersectRayCircle(
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 100, y: 0 },
      25
    );
    expect(hit).not.toBeNull();
    expect(hit.t).toBeCloseTo(75);
    expect(hit.point.x).toBeCloseTo(75);
    expect(hit.normal.x).toBeCloseTo(-1);
  });

  it('computes point-to-segment distance and wraps angles cleanly', () => {
    expect(
      pointToSegmentDistance({ x: 50, y: 12 }, { x: 0, y: 0 }, { x: 100, y: 0 })
    ).toBeCloseTo(12);
    expect(normalizeAngle(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
    expect(normalizeAngle(-Math.PI - 0.25)).toBeCloseTo(Math.PI - 0.25);

    const { p1, p2 } = segmentEndpoints(100, 100, 80, 0);
    expect(p1).toEqual({ x: 60, y: 100 });
    expect(p2).toEqual({ x: 140, y: 100 });
  });
});
