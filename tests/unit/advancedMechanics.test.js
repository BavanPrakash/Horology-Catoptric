import { describe, expect, it } from 'vitest';
import { createPlayer } from '@/game/Player.js';
import { updateGravityPads } from '@/mechanics/GravitySystem.js';
import { updateHazards } from '@/mechanics/HazardSystem.js';
import { updatePivotingMirrors } from '@/mechanics/Mechanism.js';
import { RayTracer } from '@/optics/RayTracer.js';

describe('Advanced mechanics: polarity pads, hazard brakes & beam occlusion', () => {
  it('inverts gravity on stepping onto a polarity pad and honors cooldown', () => {
    const world = { gravity: { x: 0, y: 980 } };
    const pads = [{ id: 'pad-1', x: 200, y: 200, radius: 28, cooldown: 0, pulse: 0 }];
    const player = createPlayer(200, 200);

    expect(updateGravityPads(pads, player, world, 1 / 60)).toBe(true);
    expect(world.gravity.y).toBe(-980);
    expect(player.vy).toBeGreaterThan(-100);

    // Cooldown prevents jitter-flipping on the very next frame
    expect(updateGravityPads(pads, player, world, 1 / 60)).toBe(false);
    expect(world.gravity.y).toBe(-980);
  });

  it('occludes sunbeams when a light-blocking hazard sweeps across, and clears when braked', () => {
    const tracer = new RayTracer();
    const hazards = [
      {
        id: 'sw-block',
        type: 'sweeper',
        x: 300,
        y: 260,
        length: 120,
        startAngle: -Math.PI / 2, // pointing straight UP through y=200
        endAngle: -Math.PI / 2,
        parkAngle: -Math.PI * 0.14, // parked safely below y=200
        blocksLight: true,
        brakedBy: 'r-brake',
        brakeThreshold: 0.5,
      },
    ];
    const receivers = [
      { id: 'r-brake', x: 100, y: 500, radius: 20, charge: 0 },
      { id: 'r-target', x: 500, y: 200, radius: 20, charge: 0 },
    ];
    const scene = {
      emitters: [{ id: 'e1', x: 100, y: 200, angle: 0, color: '#ffcb57', intensity: 1 }],
      hazards,
      receivers,
    };

    // Unbraked blade slices beam at x=300
    updateHazards(hazards, 0, { receivers });
    const blocked = tracer.trace(scene);
    expect(blocked.receiverHits['r-target']).toBe(0);
    expect(blocked.hitElementIds).toContain('sw-block');

    // Charge brake receiver -> blade parks safely below beam, light hits target!
    receivers[0].charge = 1;
    for (let i = 0; i < 40; i += 1) {
      updateHazards(hazards, i / 60, { receivers });
    }
    expect(hazards[0].braked).toBe(true);
    const cleared = tracer.trace(scene);
    expect(cleared.receiverHits['r-target']).toBeGreaterThan(0.9);
  });

  it('swings gravity-responsive plumb-bob mirrors cleanly when gravity polarity flips', () => {
    const mirrors = [
      {
        id: 'm-plumb',
        gravityMirror: true,
        angle: -0.2,
        normalAngle: -0.2,
        invertedAngle: Math.PI / 4,
        pivotSpeed: 10,
      },
    ];

    for (let i = 0; i < 45; i += 1) {
      updatePivotingMirrors(mirrors, [], [], 1 / 60, { x: 0, y: -980 });
    }
    expect(mirrors[0].angle).toBeCloseTo(Math.PI / 4, 2);

    for (let i = 0; i < 45; i += 1) {
      updatePivotingMirrors(mirrors, [], [], 1 / 60, { x: 0, y: 980 });
    }
    expect(mirrors[0].angle).toBeCloseTo(-0.2, 2);
  });
});
