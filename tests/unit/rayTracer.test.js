import { describe, expect, it } from 'vitest';
import { RayTracer } from '@/optics/RayTracer.js';

describe('RayTracer catoptric optics', () => {
  it('reflects a golden sunbeam across a 45° mirror into a solar receiver', () => {
    const tracer = new RayTracer();
    const result = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 200, angle: 0, color: '#ffcb57', intensity: 1 }],
      mirrors: [{ id: 'm1', x: 200, y: 200, length: 100, angle: -Math.PI / 4 }],
      receivers: [{ id: 'r1', x: 200, y: 40, radius: 20, requiredColor: '#ffcb57' }],
    });

    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].hitType).toBe('mirror');
    expect(result.segments[1].hitType).toBe('receiver');
    expect(result.receiverHits.r1).toBeGreaterThan(0.9);
  });

  it('blocks beams with opaque brass walls', () => {
    const tracer = new RayTracer();
    const result = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      walls: [{ id: 'w1', p1: { x: 120, y: 50 }, p2: { x: 120, y: 150 } }],
      receivers: [{ id: 'r1', x: 300, y: 100, radius: 20 }],
    });

    expect(result.segments).toHaveLength(1);
    expect(result.segments[0].hitType).toBe('wall');
    expect(result.receiverHits.r1).toBe(0);
  });

  it('splits a beam into reflected and transmitted halves at a beam splitter', () => {
    const tracer = new RayTracer();
    const result = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 200, angle: 0, color: '#ffcb57', intensity: 1 }],
      splitters: [{ id: 's1', x: 200, y: 200, length: 100, angle: -Math.PI / 4 }],
      receivers: [
        { id: 'r-up', x: 200, y: 40, radius: 20 },
        { id: 'r-right', x: 360, y: 200, radius: 20 },
      ],
    });

    expect(result.receiverHits['r-up']).toBeCloseTo(0.5);
    expect(result.receiverHits['r-right']).toBeCloseTo(0.5);
  });

  it('recolors beams through optical filters and checks receiver color matching', () => {
    const tracer = new RayTracer();
    const result = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      filters: [{ id: 'f1', x: 150, y: 100, length: 80, angle: Math.PI / 2, color: '#69c8ff' }],
      receivers: [{ id: 'r-blue', x: 300, y: 100, radius: 20, requiredColor: '#69c8ff' }],
    });

    expect(result.receiverHits['r-blue']).toBeGreaterThan(0.8);
  });

  it('stops tracing infinite parallel mirror loops at maxBounces', () => {
    const tracer = new RayTracer({ maxBounces: 5, maxSegments: 10 });
    const result = tracer.trace({
      emitters: [{ id: 'e1', x: 100, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      mirrors: [
        { id: 'left', x: 50, y: 100, length: 120, angle: Math.PI / 2 },
        { id: 'right', x: 250, y: 100, length: 120, angle: Math.PI / 2 },
      ],
      receivers: [],
    });

    expect(result.segments.length).toBeLessThanOrEqual(6);
  });

  it('reflects only on the silvered front face of single-sided mirrors and records direction metadata', () => {
    const tracer = new RayTracer();
    const frontHit = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 200, angle: 0, color: '#ffcb57', intensity: 1 }],
      mirrors: [
        {
          id: 'm-front',
          x: 200,
          y: 200,
          length: 100,
          angle: Math.PI / 2,
          singleSided: true,
          frontAngle: Math.PI, // faces left toward incoming ray
        },
      ],
      receivers: [],
    });
    expect(frontHit.segments).toHaveLength(2);
    expect(frontHit.segments[0].dir.x).toBeCloseTo(1);
    expect(frontHit.segments[0].length).toBeCloseTo(200);
    expect(frontHit.hitElementIds).toContain('m-front');

    const backHit = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 200, angle: 0, color: '#ffcb57', intensity: 1 }],
      mirrors: [
        {
          id: 'm-back',
          x: 200,
          y: 200,
          length: 100,
          angle: Math.PI / 2,
          singleSided: true,
          frontAngle: 0, // faces right away from incoming ray
        },
      ],
      receivers: [],
    });
    expect(backHit.segments).toHaveLength(1);
  });

  it('blocks beams when a mechanical gate is closed and passes them when open', () => {
    const tracer = new RayTracer();
    const closed = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      gates: [{ id: 'g1', p1: { x: 150, y: 40 }, p2: { x: 150, y: 160 }, openAmount: 0 }],
      receivers: [{ id: 'r1', x: 300, y: 100, radius: 20 }],
    });
    expect(closed.segments[0].hitType).toBe('gate');
    expect(closed.receiverHits.r1).toBe(0);

    const open = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      gates: [{ id: 'g1', p1: { x: 150, y: 40 }, p2: { x: 150, y: 160 }, openAmount: 1 }],
      receivers: [{ id: 'r1', x: 300, y: 100, radius: 20 }],
    });
    expect(open.segments[0].hitType).toBe('receiver');
    expect(open.receiverHits.r1).toBeGreaterThan(0.9);
  });
});
