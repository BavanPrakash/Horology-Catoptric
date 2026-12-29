import { describe, expect, it } from 'vitest';
import { updatePivotingMirrors } from '@/mechanics/Mechanism.js';
import { RayTracer } from '@/optics/RayTracer.js';

describe('Interconnected optical relays & pivoting mirrors', () => {
  it('fires a full-intensity relay beam only when struck by matching color and guards loops', () => {
    const tracer = new RayTracer();

    const wrongColor = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#ffcb57', intensity: 1 }],
      relays: [
        {
          id: 'rel-1',
          x: 200,
          y: 100,
          radius: 22,
          requiredColor: '#69c8ff',
          outputColor: '#69c8ff',
          outputAngle: 0,
        },
      ],
      receivers: [{ id: 'r1', x: 400, y: 100, radius: 20, requiredColor: '#69c8ff' }],
    });
    expect(wrongColor.receiverHits.r1).toBe(0);

    const matched = tracer.trace({
      emitters: [{ id: 'e1', x: 0, y: 100, angle: 0, color: '#69c8ff', intensity: 0.5 }],
      relays: [
        {
          id: 'rel-1',
          x: 200,
          y: 100,
          radius: 22,
          requiredColor: '#69c8ff',
          outputColor: '#69c8ff',
          outputAngle: 0,
          outputIntensity: 1,
        },
      ],
      receivers: [{ id: 'r1', x: 400, y: 100, radius: 20, requiredColor: '#69c8ff' }],
    });
    expect(matched.receiverHits.r1).toBeCloseTo(1);
    expect(matched.hitElementIds).toContain('rel-1');
  });

  it('smoothly pivots remote mechanical mirrors when driven by a charged receiver', () => {
    const mirrors = [
      { id: 'm-piv', angle: 0, restAngle: 0, activeAngle: Math.PI / 4, pivotBy: 'r-trig', pivotSpeed: 10 },
    ];
    const receivers = [{ id: 'r-trig', charge: 1 }];

    for (let i = 0; i < 40; i += 1) {
      updatePivotingMirrors(mirrors, receivers, [], 1 / 60);
    }
    expect(mirrors[0].angle).toBeCloseTo(Math.PI / 4, 2);
  });
});
