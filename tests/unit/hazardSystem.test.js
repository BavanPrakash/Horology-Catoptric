import { describe, expect, it } from 'vitest';
import { createPlayer } from '@/game/Player.js';
import {
  applyHazardHit,
  checkHazardCollisions,
  harmonicPhase,
  HAZARD_CONFIG,
  updateHazards,
} from '@/mechanics/HazardSystem.js';

describe('Moving mainspring hazard system', () => {
  it('oscillates smoothly with dwell apexes at t=0 and t=1', () => {
    const start = harmonicPhase(0, 4, 0);
    const mid = harmonicPhase(2, 4, 0);
    const peak = harmonicPhase(1, 4, 0);
    expect(start.t).toBeCloseTo(0);
    expect(start.speedFactor).toBeCloseTo(0);
    expect(mid.t).toBeCloseTo(1);
    expect(mid.speedFactor).toBeCloseTo(0);
    expect(peak.t).toBeCloseTo(0.5);
    expect(peak.speedFactor).toBeCloseTo(1);
  });

  it('detects collisions on sweeping blade and piston head with forgiving hitbox', () => {
    const hazards = [
      {
        id: 'sw1',
        type: 'sweeper',
        x: 500,
        y: 300,
        length: 120,
        bladeWidth: 12,
        startAngle: 0,
        endAngle: 0,
      },
      {
        id: 'ps1',
        type: 'piston',
        p1: { x: 200, y: 500 },
        p2: { x: 200, y: 400 },
        radius: 18,
      },
    ];
    updateHazards(hazards, 0);

    // Clear miss outside forgiving hitbox
    const safePlayer = createPlayer(560, 270);
    expect(checkHazardCollisions(safePlayer, hazards)).toBeNull();

    // Direct contact on sweeping blade
    const hitPlayer = createPlayer(560, 305);
    const res = checkHazardCollisions(hitPlayer, hazards);
    expect(res).not.toBeNull();
    expect(res.hazard.id).toBe('sw1');
    expect(Math.abs(res.normal.y)).toBeCloseTo(1);

    // Direct contact on piston head
    const pistonPlayer = createPlayer(210, 500);
    const pRes = checkHazardCollisions(pistonPlayer, hazards);
    expect(pRes).not.toBeNull();
    expect(pRes.hazard.id).toBe('ps1');
  });

  it('applies knockback, grants invulnerability grace period, and rewinds at 0 sparks', () => {
    const player = createPlayer(500, 300);
    const spawn = { x: 150, y: 560 };

    // Hit 1 -> recoil + i-frames, integrity 3 -> 2
    const r1 = applyHazardHit(player, { x: 0, y: 1 }, spawn);
    expect(r1.rewound).toBe(false);
    expect(player.integrity).toBe(2);
    expect(player.invulnerableTimer).toBe(HAZARD_CONFIG.INVULNERABLE_DURATION);
    expect(player.vy).toBe(HAZARD_CONFIG.KNOCKBACK_SPEED);

    // While invulnerable, hazard collision is safely ignored
    expect(
      checkHazardCollisions(player, [
        { id: 'sw1', type: 'sweeper', x: 480, y: 300, length: 80, currentAngle: 0 },
      ])
    ).toBeNull();

    // Hit 2 & 3 -> gentle rewind to safe starting alcove with fresh sparks
    applyHazardHit(player, { x: 1, y: 0 }, spawn);
    expect(player.integrity).toBe(1);
    const r3 = applyHazardHit(player, { x: 1, y: 0 }, spawn);
    expect(r3.rewound).toBe(true);
    expect(player.x).toBe(spawn.x);
    expect(player.y).toBe(spawn.y);
    expect(player.vx).toBe(0);
    expect(player.vy).toBe(0);
    expect(player.integrity).toBe(HAZARD_CONFIG.MAX_INTEGRITY);
  });
});
