import { describe, expect, it } from 'vitest';
import { createPlayer, updatePlayer } from '@/game/Player.js';
import {
  GRAVITY_CONFIG,
  hasGravity,
  invertGravity,
  updatePressurePlates,
  updateWeights,
} from '@/mechanics/GravitySystem.js';
import { updateGates } from '@/mechanics/Mechanism.js';

describe('Gravity mechanics, weights, and pressure plates', () => {
  const gravityWorld = () => ({
    bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
    gravity: { x: 0, y: GRAVITY_CONFIG.DEFAULT_Y },
    walls: [{ id: 'platform', p1: { x: 300, y: 500 }, p2: { x: 700, y: 500 }, thickness: 22 }],
    emitters: [],
    mirrors: [],
    receivers: [],
  });

  it('pulls the automaton downward, grounds on floor/platform, and jumps crisply', () => {
    const world = gravityWorld();
    const player = createPlayer(500, 420);

    // Let gravity settle player onto center platform (top surface = 500 - 11 = 489, center = 471)
    for (let i = 0; i < 45; i += 1) {
      updatePlayer(player, { x: 0, y: 0 }, false, 1 / 60, world);
    }
    expect(player.grounded).toBe(true);
    expect(player.y).toBeCloseTo(471, 0);

    // Execute jump
    updatePlayer(player, { x: 0, y: 0, jumpPressed: true, jumpHeld: true }, false, 1 / 60, world);
    expect(player.grounded).toBe(false);
    expect(player.vy).toBeLessThan(-400);
  });

  it('supports gravity inversion sending the automaton upward cleanly to the ceiling', () => {
    const world = gravityWorld();
    expect(hasGravity(world)).toBe(true);
    const flipped = invertGravity(world);
    expect(flipped.y).toBe(-GRAVITY_CONFIG.DEFAULT_Y);

    const player = createPlayer(180, 400);
    for (let i = 0; i < 90; i += 1) {
      updatePlayer(player, { x: 0, y: 0 }, false, 1 / 60, world);
    }
    expect(player.grounded).toBe(true);
    expect(player.y).toBeCloseTo(58, 0);
  });

  it('allows brass counterweights to rest on platforms, depress plates, and open gates', () => {
    const world = gravityWorld();
    const weights = [{ id: 'w1', x: 500, y: 455, radius: 20, vx: 0, vy: 0, grounded: false }];
    const plates = [{ id: 'p1', x: 500, y: 486, width: 78, pressed: false, depressAmount: 0 }];
    const gates = [{ id: 'g1', p1: { x: 740, y: 150 }, p2: { x: 740, y: 270 }, drivenBy: 'p1', openAmount: 0, isOpen: false }];

    // Step simulation so weight settles onto plate and retracts gate
    let pressedEvents = [];
    for (let i = 0; i < 40; i += 1) {
      updateWeights(weights, null, world, world.walls, 1 / 60);
      const events = updatePressurePlates(plates, null, weights, 1 / 60);
      pressedEvents = pressedEvents.concat(events);
      updateGates(gates, [], 1 / 60, plates);
    }

    expect(weights[0].grounded).toBe(true);
    expect(plates[0].pressed).toBe(true);
    expect(pressedEvents).toContain('p1');
    expect(gates[0].isOpen).toBe(true);
  });
});
