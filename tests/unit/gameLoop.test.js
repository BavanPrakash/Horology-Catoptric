import { describe, expect, it } from 'vitest';
import { GameLoop } from '@/core/GameLoop.js';

describe('GameLoop fixed-timestep scheduler', () => {
  it('runs deterministic fixed updates and clamps huge frame spikes', () => {
    let scheduled = null;
    const updates = [];
    const renders = [];

    const loop = new GameLoop({
      fixedDt: 0.05,
      maxFrameDt: 0.2,
      onUpdate: (dt) => updates.push(dt),
      onRender: (alpha) => renders.push(alpha),
      schedule: (cb) => {
        scheduled = cb;
        return 1;
      },
      cancel: () => {
        scheduled = null;
      },
    });

    loop.start();
    // Frame 0 initializes lastTime
    scheduled(1000);
    expect(updates).toHaveLength(0);
    expect(renders).toHaveLength(1);

    // Huge 5-second spike is clamped to 0.2s -> exactly 4 fixed updates of 0.05s
    scheduled(6000);
    expect(updates).toHaveLength(4);
    expect(renders).toHaveLength(2);

    loop.stop();
    expect(scheduled).toBeNull();
  });
});
