/**
 * Horological gravity mechanics & interactive weight / pressure-plate solver.
 * Handles:
 * - Directional gravity acceleration & terminal velocity clamping
 * - Pushable brass counterweights resting on floors, platforms, and plates
 * - Floor pressure plates that depress under player OR weight load and drive gates/gears
 */
import { DEFAULT_WORLD_BOUNDS, resolvePlayerCollisions } from '@/math/collision.js';

export const GRAVITY_CONFIG = Object.freeze({
  DEFAULT_Y: 980, // px/s² downward acceleration in gravity chambers
  MAX_FALL_SPEED: 640, // px/s terminal velocity
  JUMP_SPEED: 495, // px/s crisp upward jump impulse (~125px apex)
  COYOTE_TIME: 0.11, // forgiving grace window after stepping off a ledge
  JUMP_BUFFER: 0.11, // early jump press queued just before landing
  WEIGHT_DRAG: 4.5, // gentle horizontal damping when pushed
});

/**
 * Determine whether a level has gravity enabled.
 * @param {object} world
 * @returns {boolean}
 */
export function hasGravity(world) {
  return Boolean(world?.gravity && (world.gravity.x !== 0 || world.gravity.y !== 0));
}

/**
 * Flip the vertical gravity direction on a gravity-enabled level.
 * Returns the new gravity vector or null if gravity is inactive.
 * @param {object} world
 */
export function invertGravity(world) {
  if (!hasGravity(world)) return null;
  if (Math.abs(world.gravity.x) > Math.abs(world.gravity.y)) {
    world.gravity.x = -world.gravity.x;
  } else {
    world.gravity.y = -world.gravity.y;
  }
  return { ...world.gravity };
}

/**
 * Update pushable brass counterweights under gravity and player pushing.
 * @param {Array<object>} weights
 * @param {object | null} player
 * @param {object} world
 * @param {Array<object>} activeWalls
 * @param {number} dt
 */
export function updateWeights(weights, player, world, activeWalls, dt) {
  if (!weights || weights.length === 0) return;

  const gravity = world.gravity ?? { x: 0, y: 0 };
  const bounds = world.bounds ?? DEFAULT_WORLD_BOUNDS;

  for (const w of weights) {
    w.vx = w.vx ?? 0;
    w.vy = w.vy ?? 0;

    // Apply gravity if active in this level
    if (gravity.x !== 0 || gravity.y !== 0) {
      w.vx = Math.max(-GRAVITY_CONFIG.MAX_FALL_SPEED, Math.min(GRAVITY_CONFIG.MAX_FALL_SPEED, w.vx + gravity.x * dt));
      w.vy = Math.max(-GRAVITY_CONFIG.MAX_FALL_SPEED, Math.min(GRAVITY_CONFIG.MAX_FALL_SPEED, w.vy + gravity.y * dt));
    }

    // Horizontal friction damping so weights settle crisply on platforms & plates
    const damp = Math.exp(-GRAVITY_CONFIG.WEIGHT_DRAG * dt);
    w.vx *= damp;
    if (Math.abs(w.vx) < 2) w.vx = 0;

    // Player push interaction
    if (player) {
      const dx = w.x - player.x;
      const dy = w.y - player.y;
      const minDist = w.radius + player.radius;
      const dist = Math.hypot(dx, dy);
      if (dist < minDist + 2 && dist > 1e-5) {
        const nx = dx / dist;
        const ny = dy / dist;
        const pushSpeed = Math.max(0, player.vx * nx + player.vy * ny);
        if (pushSpeed > 0) {
          w.vx += nx * pushSpeed * 0.92;
          if (gravity.y === 0) {
            w.vy += ny * pushSpeed * 0.92;
          }
        }
        // Prevent overlap
        const overlap = minDist - dist;
        if (overlap > 0) {
          w.x += nx * overlap * 0.6;
          if (gravity.y === 0) w.y += ny * overlap * 0.6;
        }
      }
    }

    const col = resolvePlayerCollisions({
      x: w.x + w.vx * dt,
      y: w.y + w.vy * dt,
      radius: w.radius,
      bounds,
      walls: activeWalls,
      circles: [],
    });

    if (col.collided) {
      const vn = w.vx * col.normal.x + w.vy * col.normal.y;
      if (vn < 0) {
        w.vx -= vn * col.normal.x;
        w.vy -= vn * col.normal.y;
      }
    }

    w.x = col.x;
    w.y = col.y;
    w.grounded = col.collided && (gravity.y > 0 ? col.normal.y < -0.5 : col.normal.y > 0.5);
  }
}

/**
 * Evaluate all brass pressure plates against the player and counterweights.
 * Returns IDs of plates that transitioned to active this tick.
 * @param {Array<object>} plates
 * @param {object | null} player
 * @param {Array<object>} weights
 * @param {number} dt
 * @returns {string[]} Newly pressed plate IDs
 */
export function updatePressurePlates(plates, player, weights, dt) {
  const newlyPressed = [];
  if (!plates || plates.length === 0) return newlyPressed;

  const isOverlapping = (plate, entity) => {
    if (!entity) return false;
    const halfW = (plate.width ?? 74) * 0.5;
    const reachY = 26;
    return (
      Math.abs(entity.x - plate.x) <= halfW + entity.radius * 0.6 &&
      Math.abs(entity.y - plate.y) <= reachY + entity.radius
    );
  };

  for (const plate of plates) {
    const wasPressed = Boolean(plate.pressed);
    let pressed = isOverlapping(plate, player);
    if (!pressed && weights) {
      for (const w of weights) {
        if (isOverlapping(plate, w)) {
          pressed = true;
          break;
        }
      }
    }

    plate.pressed = pressed;
    const prevDepth = plate.depressAmount ?? 0;
    const targetDepth = pressed ? 1 : 0;
    const speed = 7.5;
    plate.depressAmount =
      prevDepth < targetDepth
        ? Math.min(1, prevDepth + dt * speed)
        : Math.max(0, prevDepth - dt * speed);

    if (pressed && !wasPressed) {
      newlyPressed.push(plate.id);
    }
  }

  return newlyPressed;
}

/**
 * Evaluate glowing gravity-inversion floor/ceiling pads.
 * Stepping onto an active pad smoothly flips vertical gravity with a cooldown
 * so players never bounce uncontrollably inside the same pad.
 *
 * @param {Array<object>} pads
 * @param {object | null} player
 * @param {object} world
 * @param {number} dt
 * @returns {boolean} True when gravity inverted this tick
 */
export function updateGravityPads(pads, player, world, dt) {
  if (!pads || pads.length === 0 || !player || !hasGravity(world)) return false;

  let flipped = false;
  for (const pad of pads) {
    pad.cooldown = Math.max(0, (pad.cooldown ?? 0) - dt);
    const radius = pad.radius ?? 28;
    const dist = Math.hypot(player.x - pad.x, player.y - pad.y);

    if (dist <= radius + player.radius * 0.65 && pad.cooldown <= 0 && !flipped) {
      invertGravity(world);
      pad.cooldown = pad.resetCooldown ?? 0.65;
      pad.pulse = 1;
      // Nudge velocity gently toward the new gravity pull
      player.vy = Math.sign(world.gravity.y) * 90;
      flipped = true;
    } else {
      pad.pulse = Math.max(0, (pad.pulse ?? 0) - dt * 2.2);
    }
  }

  return flipped;
}
