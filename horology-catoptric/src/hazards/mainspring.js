const EPSILON = 1e-9;

/**
 * Creates a moving mainspring coil hazard descriptor.
 *
 * @param {{
 *   id: string,
 *   x: number,
 *   y: number,
 *   radius?: number,
 *   axis?: 'horizontal' | 'vertical',
 *   speed?: number,
 *   direction?: 1 | -1,
 *   min?: number,
 *   max?: number,
 *   coils?: number,
 *   active?: boolean
 * }} config
 */
export function createMainspringHazard({
  id,
  x,
  y,
  radius = 20,
  axis = 'horizontal',
  speed = 80,
  direction = 1,
  min,
  max,
  coils = 4,
  active = true,
}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Mainspring hazard requires a non-empty string id.');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Mainspring hazard requires finite numeric x and y coordinates.');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error('Mainspring hazard requires a positive radius.');
  }
  if (axis !== 'horizontal' && axis !== 'vertical') {
    throw new Error('Mainspring hazard axis must be "horizontal" or "vertical".');
  }
  if (!Number.isFinite(speed) || speed < 0) {
    throw new Error('Mainspring hazard speed must be a non-negative finite number.');
  }

  const baseCoord = axis === 'horizontal' ? x : y;
  const boundMin = Number.isFinite(min) ? min : baseCoord - 60;
  const boundMax = Number.isFinite(max) ? max : baseCoord + 60;
  const low = Math.min(boundMin, boundMax);
  const high = Math.max(boundMin, boundMax);

  const clampedX = axis === 'horizontal' ? Math.max(low, Math.min(high, x)) : x;
  const clampedY = axis === 'vertical' ? Math.max(low, Math.min(high, y)) : y;
  const dir = direction >= 0 ? 1 : -1;
  const isActive = Boolean(active);

  return {
    id,
    x: clampedX,
    y: clampedY,
    radius,
    axis,
    speed,
    direction: dir,
    min: low,
    max: high,
    coils: Math.max(2, Math.floor(coils)),
    active: isActive,
    initial: Object.freeze({
      x: clampedX,
      y: clampedY,
      direction: dir,
      active: isActive,
    }),
  };
}

/**
 * Advances a single mainspring hazard using delta-time movement and exact
 * boundary reflection within [min, max].
 *
 * @param {ReturnType<typeof createMainspringHazard>} hazard
 * @param {number} dtSeconds
 */
export function updateMainspringHazard(hazard, dtSeconds) {
  if (
    !hazard ||
    !hazard.active ||
    !Number.isFinite(dtSeconds) ||
    dtSeconds <= 0 ||
    !Number.isFinite(hazard.speed) ||
    hazard.speed <= 0
  ) {
    return hazard;
  }

  const span = hazard.max - hazard.min;
  if (span <= EPSILON) {
    if (hazard.axis === 'horizontal') {
      hazard.x = hazard.min;
    } else {
      hazard.y = hazard.min;
    }
    return hazard;
  }

  let pos = hazard.axis === 'horizontal' ? hazard.x : hazard.y;
  let dir = hazard.direction >= 0 ? 1 : -1;
  const period = 2 * span;
  let remaining = (hazard.speed * dtSeconds) % period;

  while (remaining > 1e-12) {
    if (dir > 0) {
      const distToEdge = hazard.max - pos;
      if (remaining < distToEdge) {
        pos += remaining;
        remaining = 0;
      } else {
        pos = hazard.max;
        remaining -= distToEdge;
        dir = -1;
      }
    } else {
      const distToEdge = pos - hazard.min;
      if (remaining < distToEdge) {
        pos -= remaining;
        remaining = 0;
      } else {
        pos = hazard.min;
        remaining -= distToEdge;
        dir = 1;
      }
    }
  }

  if (hazard.axis === 'horizontal') {
    hazard.x = Math.max(hazard.min, Math.min(hazard.max, pos));
  } else {
    hazard.y = Math.max(hazard.min, Math.min(hazard.max, pos));
  }
  hazard.direction = dir;

  return hazard;
}

/**
 * Updates an array of mainspring hazards independently.
 *
 * @param {Array<ReturnType<typeof createMainspringHazard>>} hazards
 * @param {number} dtSeconds
 */
export function updateMainspringHazards(hazards, dtSeconds) {
  if (!Array.isArray(hazards)) {
    return hazards;
  }
  for (const hazard of hazards) {
    updateMainspringHazard(hazard, dtSeconds);
  }
  return hazards;
}

/**
 * Restores a single mainspring hazard to its initial configuration.
 *
 * @param {ReturnType<typeof createMainspringHazard>} hazard
 */
export function resetMainspringHazard(hazard) {
  if (!hazard || !hazard.initial) {
    return hazard;
  }
  hazard.x = hazard.initial.x;
  hazard.y = hazard.initial.y;
  hazard.direction = hazard.initial.direction;
  hazard.active = hazard.initial.active;
  return hazard;
}

/**
 * Restores all mainspring hazards in a collection to their initial states.
 *
 * @param {Array<ReturnType<typeof createMainspringHazard>>} hazards
 */
export function resetMainspringHazards(hazards) {
  if (!Array.isArray(hazards)) {
    return hazards;
  }
  for (const hazard of hazards) {
    resetMainspringHazard(hazard);
  }
  return hazards;
}

/**
 * Checks overlap between a player collider (circle `{ x, y, radius }` or
 * AABB `{ x, y, width, height }`) and a single mainspring hazard.
 * Strict interior overlap sets `collided: true`; exact boundary contact sets
 * `touching: true, collided: false`.
 *
 * @param {{ x: number, y: number, radius?: number, width?: number, height?: number }} playerCollider
 * @param {ReturnType<typeof createMainspringHazard>} hazard
 */
export function checkMainspringCollision(playerCollider, hazard) {
  const empty = {
    collided: false,
    touching: false,
    distance: Infinity,
    penetration: 0,
    hazardId: hazard?.id ?? null,
    hazard: hazard ?? null,
  };

  if (!playerCollider || !hazard || !hazard.active) {
    return empty;
  }

  let distance;
  let threshold;

  if (
    typeof playerCollider.width === 'number' &&
    typeof playerCollider.height === 'number'
  ) {
    const closestX = Math.max(
      playerCollider.x,
      Math.min(hazard.x, playerCollider.x + playerCollider.width)
    );
    const closestY = Math.max(
      playerCollider.y,
      Math.min(hazard.y, playerCollider.y + playerCollider.height)
    );
    distance = Math.hypot(hazard.x - closestX, hazard.y - closestY);
    threshold = hazard.radius;
  } else {
    const playerRadius = Math.max(0, playerCollider.radius ?? 0);
    distance = Math.hypot(hazard.x - playerCollider.x, hazard.y - playerCollider.y);
    threshold = hazard.radius + playerRadius;
  }

  const diff = threshold - distance;
  if (diff > 1e-6) {
    return {
      collided: true,
      touching: false,
      distance,
      penetration: diff,
      hazardId: hazard.id,
      hazard,
    };
  }

  if (Math.abs(diff) <= 1e-6) {
    return {
      collided: false,
      touching: true,
      distance,
      penetration: 0,
      hazardId: hazard.id,
      hazard,
    };
  }

  return {
    collided: false,
    touching: false,
    distance,
    penetration: 0,
    hazardId: hazard.id,
    hazard,
  };
}

/**
 * Checks collisions between a player collider and all active mainspring hazards.
 * Returns structured collision information without modifying any game state.
 *
 * @param {{ x: number, y: number, radius?: number, width?: number, height?: number }} playerCollider
 * @param {Array<ReturnType<typeof createMainspringHazard>>} hazards
 */
export function checkMainspringCollisions(playerCollider, hazards) {
  const hits = [];
  let touching = false;

  if (Array.isArray(hazards)) {
    for (const hazard of hazards) {
      const result = checkMainspringCollision(playerCollider, hazard);
      if (result.collided) {
        hits.push(result);
      } else if (result.touching) {
        touching = true;
      }
    }
  }

  return {
    collided: hits.length > 0,
    touching: hits.length === 0 && touching,
    hits,
    firstHit: hits[0] ?? null,
  };
}
