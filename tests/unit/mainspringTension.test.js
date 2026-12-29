import { describe, expect, it } from 'vitest';
import { createMainspringState, updateMainspring } from '@/mechanics/MainspringTension.js';

describe('Slipping mainspring tension system', () => {
  it('winds tension to 1.0, triggers a slip burst with speed boost, and unwinds cleanly', () => {
    const spring = createMainspringState({
      initialTension: 0.85,
      windRate: 0.3,
      unwindRate: 0.5,
      slipDuration: 1.0,
      speedBoost: 1.7,
    });

    const step1 = updateMainspring(spring, [], 0.6);
    expect(step1.slipped).toBe(true);
    expect(step1.speedMultiplier).toBe(1.7);
    expect(spring.slipping).toBe(true);
    expect(spring.slipCount).toBe(1);

    // Unwinds smoothly during slip duration
    const step2 = updateMainspring(spring, [], 0.5);
    expect(step2.slipped).toBe(false);
    expect(step2.speedMultiplier).toBe(1.7);
    expect(spring.tension).toBeLessThan(1);

    // Finishes slip cleanly back to normal speed
    const step3 = updateMainspring(spring, [], 0.6);
    expect(step3.speedMultiplier).toBe(1);
    expect(spring.slipping).toBe(false);
  });

  it('bleeds off tension safely when stabilized by a charged solar receiver', () => {
    const spring = createMainspringState({
      initialTension: 0.7,
      windRate: 0.25,
      unwindRate: 0.4,
      stabilizedBy: 'r-stab',
    });
    const receivers = [{ id: 'r-stab', charge: 0.8 }];

    const res = updateMainspring(spring, receivers, 1.0);
    expect(res.slipped).toBe(false);
    expect(res.speedMultiplier).toBe(1);
    expect(spring.stabilized).toBe(true);
    expect(spring.tension).toBeLessThan(0.7);
  });
});
