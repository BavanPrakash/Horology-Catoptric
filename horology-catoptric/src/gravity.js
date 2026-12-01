export const ACTIONS_PER_ROTATION = 5;

export const GRAVITY_DIRECTIONS = Object.freeze([
  Object.freeze({ index: 0, name: 'DOWN', angleDegrees: 0, vector: Object.freeze({ x: 0, y: 1 }) }),
  Object.freeze({ index: 1, name: 'LEFT', angleDegrees: 90, vector: Object.freeze({ x: -1, y: 0 }) }),
  Object.freeze({ index: 2, name: 'UP', angleDegrees: 180, vector: Object.freeze({ x: 0, y: -1 }) }),
  Object.freeze({ index: 3, name: 'RIGHT', angleDegrees: 270, vector: Object.freeze({ x: 1, y: 0 }) }),
]);

function normalizeDirectionIndex(direction) {
  if (!Number.isFinite(direction)) {
    return 0;
  }
  const rounded = Math.trunc(direction);
  return ((rounded % 4) + 4) % 4;
}

/**
 * Returns the screen-space unit gravity vector for the given direction index (0-3).
 *
 * @param {number} direction
 * @returns {{ x: number, y: number }}
 */
export function getGravityVector(direction) {
  const idx = normalizeDirectionIndex(direction);
  const { x, y } = GRAVITY_DIRECTIONS[idx].vector;
  return { x, y };
}

/**
 * Returns the human-readable direction label ('DOWN' | 'LEFT' | 'UP' | 'RIGHT').
 *
 * @param {number} direction
 * @returns {string}
 */
export function getGravityDirectionName(direction) {
  const idx = normalizeDirectionIndex(direction);
  return GRAVITY_DIRECTIONS[idx].name;
}

/**
 * Computes derived gravity telemetry from the canonical game state
 * without duplicating stored properties.
 *
 * @param {{ actions?: number, gravityDirection?: number }} state
 */
export function getGravityState(state) {
  const totalActions = Math.max(0, Math.trunc(state?.actions ?? 0));
  const direction = normalizeDirectionIndex(state?.gravityDirection ?? 0);
  const spec = GRAVITY_DIRECTIONS[direction];
  const cycleActions = totalActions % ACTIONS_PER_ROTATION;
  const actionsRemaining = ACTIONS_PER_ROTATION - cycleActions;
  const rotationCount = Math.floor(totalActions / ACTIONS_PER_ROTATION);

  return {
    direction,
    name: spec.name,
    angleDegrees: spec.angleDegrees,
    vector: { x: spec.vector.x, y: spec.vector.y },
    totalActions,
    cycleActions,
    actionsRemaining,
    rotationCount,
    threshold: ACTIONS_PER_ROTATION,
  };
}

/**
 * Centralized action registration function.
 * Increments the action counter only for valid gameplay actions while playing,
 * and rotates gravity 90 degrees clockwise every 5 successful actions.
 *
 * @param {{ status?: string, actions?: number, gravityDirection?: number }} state
 * @param {boolean | { valid?: boolean, type?: string }} [action=true]
 */
export function registerSuccessfulAction(state, action = true) {
  const isValid =
    typeof action === 'boolean'
      ? action
      : Boolean(action && action.valid !== false);

  if (!state || state.status !== 'playing' || !isValid) {
    return {
      accepted: false,
      rotated: false,
      previousDirection: normalizeDirectionIndex(state?.gravityDirection ?? 0),
      currentDirection: normalizeDirectionIndex(state?.gravityDirection ?? 0),
      gravity: getGravityState(state),
    };
  }

  const previousDirection = normalizeDirectionIndex(state.gravityDirection ?? 0);
  state.actions = Math.max(0, Math.trunc(state.actions ?? 0)) + 1;

  let rotated = false;
  if (state.actions % ACTIONS_PER_ROTATION === 0) {
    state.gravityDirection = (previousDirection + 1) % GRAVITY_DIRECTIONS.length;
    rotated = true;
  } else {
    state.gravityDirection = previousDirection;
  }

  return {
    accepted: true,
    rotated,
    previousDirection,
    currentDirection: state.gravityDirection,
    gravity: getGravityState(state),
  };
}

/**
 * Resets the gravity direction and action counter back to initial Phase 1 defaults.
 *
 * @param {{ actions?: number, gravityDirection?: number }} state
 */
export function resetGravityState(state) {
  if (!state) {
    return state;
  }
  state.actions = 0;
  state.gravityDirection = 0;
  return state;
}

function clampToBounds(body, bounds) {
  if (!bounds) {
    return;
  }

  const radius = Math.max(0, body.radius ?? 0);

  if (
    typeof bounds.cx === 'number' &&
    typeof bounds.cy === 'number' &&
    typeof bounds.radius === 'number'
  ) {
    const maxR = Math.max(0, bounds.radius - radius);
    const dx = body.x - bounds.cx;
    const dy = body.y - bounds.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 1e-9) {
      const nx = dx / dist;
      const ny = dy / dist;
      body.x = bounds.cx + nx * maxR;
      body.y = bounds.cy + ny * maxR;
      const radialVel = body.vx * nx + body.vy * ny;
      if (radialVel > 0) {
        body.vx -= radialVel * nx;
        body.vy -= radialVel * ny;
      }
    }
    return;
  }

  if (typeof bounds.minX === 'number' && body.x < bounds.minX + radius) {
    body.x = bounds.minX + radius;
    if (body.vx < 0) body.vx = 0;
  }
  if (typeof bounds.maxX === 'number' && body.x > bounds.maxX - radius) {
    body.x = bounds.maxX - radius;
    if (body.vx > 0) body.vx = 0;
  }
  if (typeof bounds.minY === 'number' && body.y < bounds.minY + radius) {
    body.y = bounds.minY + radius;
    if (body.vy < 0) body.vy = 0;
  }
  if (typeof bounds.maxY === 'number' && body.y > bounds.maxY - radius) {
    body.y = bounds.maxY - radius;
    if (body.vy > 0) body.vy = 0;
  }
}

/**
 * Advances a mechanical body's velocity and position under the active gravity vector
 * using semi-implicit Euler integration and delta time (seconds).
 *
 * @param {{ x: number, y: number, vx?: number, vy?: number, radius?: number, gravityScale?: number }} body
 * @param {number | { gravityDirection?: number }} stateOrDirection
 * @param {number} dtSeconds
 * @param {{ acceleration?: number, maxSpeed?: number, bounds?: object | null }} [options]
 */
export function stepGravityMovement(body, stateOrDirection, dtSeconds, options = {}) {
  if (!body || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return body;
  }

  const direction =
    typeof stateOrDirection === 'number'
      ? stateOrDirection
      : stateOrDirection?.gravityDirection ?? 0;

  const acceleration = options.acceleration ?? 400;
  const maxSpeed = options.maxSpeed ?? 600;
  const gravityScale = body.gravityScale ?? 1;
  const g = getGravityVector(direction);

  body.vx = (body.vx ?? 0) + g.x * acceleration * gravityScale * dtSeconds;
  body.vy = (body.vy ?? 0) + g.y * acceleration * gravityScale * dtSeconds;

  if (maxSpeed > 0) {
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed;
      body.vx *= scale;
      body.vy *= scale;
    }
  }

  body.x += body.vx * dtSeconds;
  body.y += body.vy * dtSeconds;

  clampToBounds(body, options.bounds ?? null);
  return body;
}
