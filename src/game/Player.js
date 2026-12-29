import { DEFAULT_WORLD_BOUNDS, resolvePlayerCollisions } from '@/math/collision.js';
import { normalize } from '@/math/vec2.js';
import { GRAVITY_CONFIG, hasGravity } from '@/mechanics/GravitySystem.js';
import { getGateSegment } from '@/optics/RayTracer.js';

export const PLAYER_CONFIG = Object.freeze({
  RADIUS: 18,
  MAX_SPEED: 295, // px/s in logical 1280×720 space
  PRECISION_MULTIPLIER: 0.42, // fine alignment walk when holding Shift
  ACCELERATION: 2200, // snappy start response
  DECELERATION: 2600, // crisp stop with zero floatiness
  TURN_ACCEL_BOOST: 1.55, // extra grip when reversing direction
  INTERACT_RADIUS: 112, // reach radius for rotating nearby brass mirrors
  MAX_TRAIL_POINTS: 16,
});

/**
 * Create a new player state object (the glowing brass clockwork automaton).
 * @param {number} x
 * @param {number} y
 */
export function createPlayer(x = 240, y = 510) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: PLAYER_CONFIG.RADIUS,
    facing: 0,
    precisionMode: false,
    moving: false,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    bobPhase: 0,
    bumpFlash: 0,
    invulnerableTimer: 0,
    integrity: 3,
    maxIntegrity: 3,
    boundaryHit: false,
    obstacleHit: false,
    nearestMirrorId: null,
    trail: [],
    _trailTimer: 0,
  };
}

/**
 * Move a single velocity component smoothly toward target using acceleration/deceleration.
 * Reversing direction gets extra grip for crisp precision puzzle control.
 */
function approachVelocity(current, target, dt) {
  const diff = target - current;
  const reversing = current !== 0 && target !== 0 && Math.sign(current) !== Math.sign(target);
  const rate =
    target === 0
      ? PLAYER_CONFIG.DECELERATION
      : reversing
        ? PLAYER_CONFIG.ACCELERATION * PLAYER_CONFIG.TURN_ACCEL_BOOST
        : PLAYER_CONFIG.ACCELERATION;

  const maxDelta = rate * dt;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}

/**
 * Step player kinematics, gravity (when enabled in level), collision resolution,
 * boundary clamping, and spark trail.
 *
 * @param {object} player
 * @param {{ x: number, y: number, jumpPressed?: boolean, jumpHeld?: boolean }} moveInput
 * @param {boolean} precisionMode True when Shift is held
 * @param {number} dt Fixed timestep in seconds
 * @param {object} world
 */
export function updatePlayer(player, moveInput, precisionMode, dt, world) {
  player.precisionMode = Boolean(precisionMode);
  player.invulnerableTimer = Math.max(0, (player.invulnerableTimer ?? 0) - dt);
  const gravityActive = hasGravity(world);

  const speedCap =
    PLAYER_CONFIG.MAX_SPEED * (player.precisionMode ? PLAYER_CONFIG.PRECISION_MULTIPLIER : 1);

  if (gravityActive) {
    const gx = world.gravity.x ?? 0;
    const gy = world.gravity.y ?? 0;
    const horizontalGravity = Math.abs(gx) > Math.abs(gy);

    if (horizontalGravity) {
      const gravSignX = gx >= 0 ? 1 : -1;
      const targetVy = moveInput.y * speedCap;
      player.vy = approachVelocity(player.vy, targetVy, dt);
      if (Math.abs(player.vy) < 0.5 && targetVy === 0) player.vy = 0;

      player.vx = Math.max(
        -GRAVITY_CONFIG.MAX_FALL_SPEED,
        Math.min(GRAVITY_CONFIG.MAX_FALL_SPEED, player.vx + gx * dt)
      );

      if (player.grounded) {
        player.coyoteTimer = GRAVITY_CONFIG.COYOTE_TIME;
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }
      if (moveInput.jumpPressed) {
        player.jumpBufferTimer = GRAVITY_CONFIG.JUMP_BUFFER;
      } else {
        player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
      }
      if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
        player.vx = -gravSignX * GRAVITY_CONFIG.JUMP_SPEED;
        player.grounded = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
      }
    } else {
      const gravSign = gy >= 0 ? 1 : -1;

      // Crisp horizontal movement
      const targetVx = moveInput.x * speedCap;
      player.vx = approachVelocity(player.vx, targetVx, dt);
      if (Math.abs(player.vx) < 0.5 && targetVx === 0) player.vx = 0;

      // Coyote time & jump buffering
      if (player.grounded) {
        player.coyoteTimer = GRAVITY_CONFIG.COYOTE_TIME;
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }

      if (moveInput.jumpPressed) {
        player.jumpBufferTimer = GRAVITY_CONFIG.JUMP_BUFFER;
      } else {
        player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
      }

      // Execute jump opposing gravity direction
      if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
        player.vy = -gravSign * GRAVITY_CONFIG.JUMP_SPEED;
        player.grounded = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
      }

      // Variable jump height cut when jump key released while rising
      if (!moveInput.jumpHeld && player.vy * gravSign < -180) {
        player.vy *= 0.88;
      }

      // Apply gravity acceleration & clamp terminal velocity
      player.vy = Math.max(
        -GRAVITY_CONFIG.MAX_FALL_SPEED,
        Math.min(GRAVITY_CONFIG.MAX_FALL_SPEED, player.vy + gy * dt)
      );
    }
  } else {
    // Top-down smooth 8-directional movement
    const hasInput = moveInput.x !== 0 || moveInput.y !== 0;
    const dir = hasInput ? normalize(moveInput) : { x: 0, y: 0 };
    const targetVx = dir.x * speedCap;
    const targetVy = dir.y * speedCap;

    player.vx = approachVelocity(player.vx, targetVx, dt);
    player.vy = approachVelocity(player.vy, targetVy, dt);

    if (Math.abs(player.vx) < 0.5 && targetVx === 0) player.vx = 0;
    if (Math.abs(player.vy) < 0.5 && targetVy === 0) player.vy = 0;
    player.grounded = false;
  }

  const nextX = player.x + player.vx * dt;
  const nextY = player.y + player.vy * dt;

  // Build solid circular collision proxies without creating merged intermediate arrays
  const circles = [];
  for (const e of world.emitters ?? []) {
    circles.push({ x: e.x, y: e.y, radius: 32 });
  }
  for (const r of world.receivers ?? []) {
    circles.push({ x: r.x, y: r.y, radius: r.radius + 10 });
  }
  for (const m of world.mirrors ?? []) {
    circles.push({ x: m.x, y: m.y, radius: 13 });
  }
  for (const s of world.splitters ?? []) {
    circles.push({ x: s.x, y: s.y, radius: 13 });
  }

  // Combine permanent walls with currently closed sliding gates
  const activeWalls = (world.walls ?? []).slice();
  for (const gate of world.gates ?? []) {
    const seg = getGateSegment(gate);
    if (seg.enabled) {
      activeWalls.push({ p1: seg.p1, p2: seg.p2, thickness: 18, enabled: true });
    }
  }

  const col = resolvePlayerCollisions({
    x: nextX,
    y: nextY,
    radius: player.radius,
    bounds: world.bounds ?? DEFAULT_WORLD_BOUNDS,
    walls: activeWalls,
    circles,
  });

  if (col.collided) {
    const vn = player.vx * col.normal.x + player.vy * col.normal.y;
    if (vn < 0) {
      player.vx -= vn * col.normal.x;
      player.vy -= vn * col.normal.y;
    }
    player.bumpFlash = Math.min(1, player.bumpFlash + 0.35);
  } else {
    player.bumpFlash = Math.max(0, player.bumpFlash - dt * 3.8);
  }

  if (gravityActive) {
    const bounds = world.bounds ?? DEFAULT_WORLD_BOUNDS;
    if (Math.abs(world.gravity.x ?? 0) > Math.abs(world.gravity.y ?? 0)) {
      const gravSignX = world.gravity.x >= 0 ? 1 : -1;
      player.grounded =
        (col.collided && col.normal.x * gravSignX < -0.55) ||
        (gravSignX > 0 && Math.abs(col.x - (bounds.maxX - player.radius)) < 0.8) ||
        (gravSignX < 0 && Math.abs(col.x - (bounds.minX + player.radius)) < 0.8);
    } else {
      const gravSign = world.gravity.y >= 0 ? 1 : -1;
      player.grounded =
        (col.collided && col.normal.y * gravSign < -0.55) ||
        (gravSign > 0 && Math.abs(col.y - (bounds.maxY - player.radius)) < 0.8) ||
        (gravSign < 0 && Math.abs(col.y - (bounds.minY + player.radius)) < 0.8);
    }
  }

  player.x = col.x;
  player.y = col.y;
  player.boundaryHit = col.boundaryHit;
  player.obstacleHit = col.obstacleHit;

  const speed = Math.hypot(player.vx, player.vy);
  player.moving = speed > 6;

  if (moveInput.x !== 0 || (!gravityActive && moveInput.y !== 0)) {
    const targetFacing = gravityActive
      ? Math.atan2(0, moveInput.x)
      : Math.atan2(moveInput.y, moveInput.x);
    let diff = targetFacing - player.facing;
    while (diff <= -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    player.facing += diff * Math.min(1, dt * 16);
  }

  if (player.moving) {
    player.bobPhase += dt * (player.precisionMode ? 5 : 10);
  } else {
    player.bobPhase += dt * 2.2;
  }

  // Update luminous golden spark trail
  player._trailTimer += dt;
  if (player.moving && player._trailTimer >= 0.025) {
    player._trailTimer = 0;
    player.trail.push({ x: player.x, y: player.y, life: 1 });
    if (player.trail.length > PLAYER_CONFIG.MAX_TRAIL_POINTS) {
      player.trail.shift();
    }
  }
  for (let i = player.trail.length - 1; i >= 0; i -= 1) {
    player.trail[i].life -= dt * 2.8;
    if (player.trail[i].life <= 0) {
      player.trail.splice(i, 1);
    }
  }

  // Find nearest rotatable optical element (mirror or splitter) without array spread allocation
  let nearestId = null;
  let nearestDist = PLAYER_CONFIG.INTERACT_RADIUS;
  for (const el of world.mirrors ?? []) {
    if (el.rotatable === false) continue;
    const d = Math.hypot(el.x - player.x, el.y - player.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestId = el.id;
    }
  }
  for (const el of world.splitters ?? []) {
    if (el.rotatable === false) continue;
    const d = Math.hypot(el.x - player.x, el.y - player.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestId = el.id;
    }
  }
  player.nearestMirrorId = nearestId;

  return col;
}
