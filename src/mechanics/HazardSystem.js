/**
 * Moving mainspring hazard system for Horology Catoptric.
 *
 * Supports two antique clockwork hazard types with fair sinusoidal dwell easing:
 *  - sweeper: oscillating blued-steel mainspring arm tethered to a coiled anchor pivot
 *  - piston:  linearly sliding escapement piston driven by a compressing brass coil spring
 */
import { pointToSegmentDistance } from '@/math/geometry.js';
import { normalize } from '@/math/vec2.js';

export const HAZARD_CONFIG = Object.freeze({
  HITBOX_SCALE: 0.84, // slightly forgiving collision box for fair near-misses
  INVULNERABLE_DURATION: 1.35, // seconds of grace after taking a hit
  KNOCKBACK_SPEED: 380, // crisp recoil impulse away from blade
  HITSTOP_DURATION: 0.055, // brief impact freeze frame for tactile feel
  SHAKE_DURATION: 0.24, // subtle camera shake decay time
  MAX_INTEGRITY: 3, // Chronometer sparks before gentle rewind to spawn
});

/**
 * Compute smooth sinusoidal oscillation phase in [0, 1] with natural dwell at both ends.
 * @param {number} time
 * @param {number} period
 * @param {number} [phaseOffset]
 * @returns {{ t: number, speedFactor: number }}
 */
export function harmonicPhase(time, period = 3.2, phaseOffset = 0) {
  const omega = (Math.PI * 2) / Math.max(0.4, period);
  const raw = time * omega + phaseOffset * Math.PI * 2;
  const t = 0.5 - 0.5 * Math.cos(raw); // 0 at start, 1 at end, slow dwell at apexes
  const speedFactor = Math.abs(Math.sin(raw)); // 0 at dwell, 1 at fastest mid-sweep
  return { t, speedFactor };
}

/**
 * Compute live endpoints for a sweeping mainspring blade.
 * @param {object} hazard
 */
export function getSweeperSegment(hazard) {
  const angle = hazard.currentAngle ?? hazard.startAngle ?? 0;
  const len = hazard.length ?? 110;
  const innerOffset = hazard.innerOffset ?? 16;
  return {
    p1: {
      x: hazard.x + Math.cos(angle) * innerOffset,
      y: hazard.y + Math.sin(angle) * innerOffset,
    },
    p2: {
      x: hazard.x + Math.cos(angle) * len,
      y: hazard.y + Math.sin(angle) * len,
    },
    angle,
  };
}

/**
 * Advance all moving mainspring hazards deterministically.
 * Supports solar/plate-driven braking (`brakedBy`) which smoothly parks a hazard
 * at its safe `parkAngle` / retracted position so optical beams & players can pass.
 *
 * @param {Array<object>} hazards
 * @param {number} time Elapsed chamber animation time
 * @param {object} [context] Optional receiver/plate lookup for braking
 * @param {Array<object>} [context.receivers]
 * @param {Array<object>} [context.pressurePlates]
 */
export function updateHazards(hazards, time, context = {}) {
  if (!hazards || hazards.length === 0) return;

  const receiverById = new Map((context.receivers ?? []).map((r) => [r.id, r]));
  const plateById = new Map((context.pressurePlates ?? []).map((p) => [p.id, p]));

  for (const h of hazards) {
    let braked = false;
    if (h.brakedBy) {
      const r = receiverById.get(h.brakedBy);
      const p = plateById.get(h.brakedBy);
      if (r) braked = (r.charge ?? 0) >= (h.brakeThreshold ?? 0.55);
      else if (p) braked = Boolean(p.pressed);
    }
    h.braked = braked;

    const period = h.period ?? 3.4;
    const phaseOffset = h.phaseOffset ?? 0;
    const { t, speedFactor } = harmonicPhase(time, period, phaseOffset);

    if (braked) {
      h.speedFactor = 0;
      h.telegraph = 0;
      if (h.type === 'sweeper') {
        const park = h.parkAngle ?? h.endAngle ?? -Math.PI * 0.14;
        const curr = h.currentAngle ?? park;
        h.currentAngle = curr + (park - curr) * 0.16;
      } else if (h.type === 'piston') {
        const p1 = h.p1 ?? { x: 0, y: 0 };
        h.currentX = (h.currentX ?? p1.x) + (p1.x - (h.currentX ?? p1.x)) * 0.16;
        h.currentY = (h.currentY ?? p1.y) + (p1.y - (h.currentY ?? p1.y)) * 0.16;
      }
      continue;
    }

    h.phase = t;
    h.speedFactor = speedFactor;
    h.telegraph = speedFactor > 0.28 && speedFactor < 0.72 ? 1 : 0;

    if (h.type === 'sweeper') {
      const start = h.startAngle ?? -Math.PI * 0.75;
      const end = h.endAngle ?? -Math.PI * 0.25;
      h.currentAngle = h.continuous
        ? start + (time / period + phaseOffset) * Math.PI * 2
        : start + (end - start) * t;
    } else if (h.type === 'piston') {
      const p1 = h.p1 ?? { x: 0, y: 0 };
      const p2 = h.p2 ?? { x: 0, y: 0 };
      h.currentX = p1.x + (p2.x - p1.x) * t;
      h.currentY = p1.y + (p2.y - p1.y) * t;
    }
  }
}

/**
 * Detect whether the player circle overlaps any active mainspring hazard.
 * Returns { hazard, normal, point } or null.
 * @param {object} player
 * @param {Array<object>} hazards
 */
export function checkHazardCollisions(player, hazards) {
  if (!player || !hazards || hazards.length === 0) return null;
  if ((player.invulnerableTimer ?? 0) > 0) return null;

  const playerR = player.radius * HAZARD_CONFIG.HITBOX_SCALE;

  for (const h of hazards) {
    if (h.active === false || h.braked) continue;

    if (h.type === 'sweeper') {
      const seg = getSweeperSegment(h);
      const bladeHalfW = (h.bladeWidth ?? 12) * 0.5 * HAZARD_CONFIG.HITBOX_SCALE;
      const dist = pointToSegmentDistance(player, seg.p1, seg.p2);
      if (dist < playerR + bladeHalfW) {
        // Compute safe knockback normal perpendicular to the sweeping arm
        const perpA = { x: -Math.sin(seg.angle), y: Math.cos(seg.angle) };
        const fromPivot = { x: player.x - h.x, y: player.y - h.y };
        const dotP = fromPivot.x * perpA.x + fromPivot.y * perpA.y;
        const normal = normalize(dotP >= 0 ? perpA : { x: -perpA.x, y: -perpA.y });
        return { hazard: h, normal };
      }
    } else if (h.type === 'piston') {
      const hx = h.currentX ?? h.p1?.x ?? 0;
      const hy = h.currentY ?? h.p1?.y ?? 0;
      const headR = (h.radius ?? 18) * HAZARD_CONFIG.HITBOX_SCALE;
      const dx = player.x - hx;
      const dy = player.y - hy;
      const dist = Math.hypot(dx, dy);
      if (dist < playerR + headR) {
        const normal = dist > 1e-5 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 };
        return { hazard: h, normal };
      }
    }
  }

  return null;
}

/**
 * Apply fair knockback, invulnerability grace period, and spark integrity loss.
 * If integrity reaches 0, gently rewinds the automaton to `spawn` while preserving optics.
 *
 * @param {object} player
 * @param {{ x: number, y: number }} normal Knockback direction unit vector
 * @param {{ x: number, y: number }} spawn Safe alcove respawn position
 * @returns {{ rewound: boolean }}
 */
export function applyHazardHit(player, normal, spawn) {
  player.invulnerableTimer = HAZARD_CONFIG.INVULNERABLE_DURATION;
  player.bumpFlash = 1;
  player.integrity = Math.max(0, (player.integrity ?? HAZARD_CONFIG.MAX_INTEGRITY) - 1);

  if (player.integrity <= 0) {
    player.x = spawn.x;
    player.y = spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.trail = [];
    player.integrity = HAZARD_CONFIG.MAX_INTEGRITY;
    return { rewound: true };
  }

  player.vx = normal.x * HAZARD_CONFIG.KNOCKBACK_SPEED;
  player.vy = normal.y * HAZARD_CONFIG.KNOCKBACK_SPEED;
  return { rewound: false };
}
