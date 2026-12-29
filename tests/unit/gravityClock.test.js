import { describe, expect, it } from 'vitest';
import { createGravityClockState, updateGravityClock } from '@/mechanics/GravityClock.js';

describe('Gravity Clock controller', () => {
  it('warns during final second, alternates vertical gravity on beat, and locks via receiver', () => {
    const world = { gravity: { x: 0, y: 980 } };
    const receivers = [{ id: 'r-lock', charge: 0 }];
    const clock = createGravityClockState({
      mode: 'oscillating',
      interval: 4.0,
      magnitude: 980,
      lockedBy: 'r-lock',
    });

    // At 3.2s -> inside 1s warning window
    expect(updateGravityClock(clock, world, receivers, 3.2).shifted).toBe(false);
    expect(clock.warning).toBe(true);

    // At 4.1s -> flips gravity upward!
    const res = updateGravityClock(clock, world, receivers, 0.9);
    expect(res.shifted).toBe(true);
    expect(world.gravity.y).toBe(-980);
    expect(clock.shiftCount).toBe(1);

    // Charge lock dial -> freezes clock!
    receivers[0].charge = 0.9;
    const frozen = updateGravityClock(clock, world, receivers, 5.0);
    expect(frozen.shifted).toBe(false);
    expect(clock.locked).toBe(true);
    expect(world.gravity.y).toBe(-980);
  });

  it('cycles smoothly through all 4 cardinal gravity directions in cyclical mode', () => {
    const world = { gravity: { x: 0, y: 980 } };
    const clock = createGravityClockState({ mode: 'cyclical', interval: 2.0, magnitude: 980 });

    updateGravityClock(clock, world, [], 2.0); // Left
    expect(world.gravity).toEqual({ x: -980, y: 0 });
    updateGravityClock(clock, world, [], 2.0); // Up
    expect(world.gravity).toEqual({ x: 0, y: -980 });
    updateGravityClock(clock, world, [], 2.0); // Right
    expect(world.gravity).toEqual({ x: 980, y: 0 });
    updateGravityClock(clock, world, [], 2.0); // Back Down
    expect(world.gravity).toEqual({ x: 0, y: 980 });
  });
});
