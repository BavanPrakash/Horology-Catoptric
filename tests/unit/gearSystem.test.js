import { describe, expect, it } from 'vitest';
import { areGearsMeshed, solveGearTrain, stepGears } from '@/mechanics/GearSystem.js';

describe('GearSystem mechanical coupling', () => {
  const train = [
    { id: 'g1', x: 100, y: 100, teeth: 16, radius: 64, angle: 0 },
    { id: 'g2', x: 212, y: 100, teeth: 12, radius: 48, angle: 0 },
    { id: 'g3', x: 212, y: 228, teeth: 20, radius: 80, angle: 0 },
    { id: 'isolated', x: 600, y: 600, teeth: 12, radius: 48, angle: 0 },
  ];

  it('detects meshed vs separated gears', () => {
    expect(areGearsMeshed(train[0], train[1])).toBe(true);
    expect(areGearsMeshed(train[1], train[2])).toBe(true);
    expect(areGearsMeshed(train[0], train[3])).toBe(false);
  });

  it('propagates alternating direction and tooth-ratio speeds across connected gears', () => {
    const { speeds, jammed } = solveGearTrain(train, { g1: 1.5 });
    expect(jammed).toBe(false);
    expect(speeds.g1).toBeCloseTo(1.5);
    expect(speeds.g2).toBeCloseTo(-1.5 * (16 / 12));
    expect(speeds.g3).toBeCloseTo(1.5 * (16 / 20));
    expect(speeds.isolated).toBe(0);
  });

  it('detects jamming when an odd closed loop of gears cannot spin consistently', () => {
    const triangle = [
      { id: 'a', x: 0, y: 0, teeth: 10, radius: 50, angle: 0 },
      { id: 'b', x: 100, y: 0, teeth: 10, radius: 50, angle: 0 },
      { id: 'c', x: 50, y: Math.sqrt(3) * 50, teeth: 10, radius: 50, angle: 0 },
    ];
    const { speeds, jammed } = solveGearTrain(triangle, { a: 1 });
    expect(jammed).toBe(true);
    expect(speeds.a).toBe(0);
    expect(speeds.b).toBe(0);
    expect(speeds.c).toBe(0);
  });

  it('advances gear angles cleanly on stepGears', () => {
    const gears = [{ id: 'a', x: 0, y: 0, teeth: 10, radius: 50, angle: 0 }];
    stepGears(gears, { a: 2 }, 0.5);
    expect(gears[0].angle).toBeCloseTo(1);
    expect(gears[0].angularVelocity).toBe(2);
  });
});
