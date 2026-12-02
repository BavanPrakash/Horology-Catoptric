const STATE_LOCKED = 'entry-locked';
const STATE_RELEASED = 'exit-released';

function rotateLocalPoint(pt, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: pt.x * c - pt.y * s,
    y: pt.x * s + pt.y * c,
  };
}

function pointToSegmentDistance(px, py, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-9) {
    return Math.hypot(px - a.x, py - a.y);
  }
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / lenSq));
  return Math.hypot(px - (a.x + t * vx), py - (a.y + t * vy));
}

/**
 * Creates a discrete two-state horological escapement-pallet mechanism.
 * Toggling switches between `'entry-locked'` and `'exit-released'`, pivoting
 * its opaque pallet arm(s) out of or into optical beam corridors.
 *
 * @param {{
 *   id: string,
 *   x: number,
 *   y: number,
 *   armLength?: number,
 *   hitRadius?: number,
 *   initialState?: 'entry-locked' | 'exit-released',
 *   lockAngle?: number,
 *   releaseAngle?: number,
 *   active?: boolean,
 *   label?: string,
 *   localArms?: Array<{ id?: string, a: { x: number, y: number }, b: { x: number, y: number } }>
 * }} config
 */
export function createEscapementMechanism({
  id,
  x,
  y,
  armLength = 78,
  hitRadius = 32,
  initialState = STATE_LOCKED,
  lockAngle = 0,
  releaseAngle = -Math.PI * 0.52,
  active = true,
  label = 'ESCAPEMENT',
  localArms = null,
}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Escapement mechanism requires a non-empty string id.');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Escapement mechanism requires finite numeric x and y coordinates.');
  }
  if (!Number.isFinite(hitRadius) || hitRadius <= 0) {
    throw new Error('Escapement mechanism requires a positive hitRadius.');
  }
  if (!Number.isFinite(armLength) || armLength <= 0) {
    throw new Error('Escapement mechanism requires a positive armLength.');
  }

  const normalizedInitialState =
    initialState === STATE_RELEASED ? STATE_RELEASED : STATE_LOCKED;
  const arms =
    Array.isArray(localArms) && localArms.length > 0
      ? localArms.map((arm, idx) => ({
          id: arm.id ?? `${id}-arm-${idx + 1}`,
          a: { x: arm.a.x, y: arm.a.y },
          b: { x: arm.b.x, y: arm.b.y },
        }))
      : [
          {
            id: `${id}-pallet-arm`,
            a: { x: 0, y: -10 },
            b: { x: 0, y: armLength },
          },
        ];

  const isActive = Boolean(active);

  return {
    id,
    x,
    y,
    armLength,
    hitRadius,
    active: isActive,
    label,
    state: normalizedInitialState,
    angles: {
      [STATE_LOCKED]: lockAngle,
      [STATE_RELEASED]: releaseAngle,
    },
    localArms: arms,
    initial: Object.freeze({
      state: normalizedInitialState,
      active: isActive,
    }),
  };
}

/**
 * Returns the active pivot rotation angle (radians) for an escapement mechanism.
 *
 * @param {ReturnType<typeof createEscapementMechanism>} escapement
 */
export function getEscapementAngle(escapement) {
  if (!escapement) {
    return 0;
  }
  return escapement.angles?.[escapement.state] ?? 0;
}

/**
 * Computes world-space opaque occluder segments for one escapement or an array of escapements.
 *
 * @param {ReturnType<typeof createEscapementMechanism> | Array<ReturnType<typeof createEscapementMechanism>>} escapementsOrSingle
 */
export function getEscapementOccluderSegments(escapementsOrSingle) {
  const list = Array.isArray(escapementsOrSingle)
    ? escapementsOrSingle
    : escapementsOrSingle
      ? [escapementsOrSingle]
      : [];

  const segments = [];
  for (const esc of list) {
    if (!esc || !esc.active || !Array.isArray(esc.localArms)) {
      continue;
    }
    const angle = getEscapementAngle(esc);
    for (const arm of esc.localArms) {
      const ra = rotateLocalPoint(arm.a, angle);
      const rb = rotateLocalPoint(arm.b, angle);
      segments.push({
        id: arm.id,
        escapementId: esc.id,
        active: true,
        a: { x: esc.x + ra.x, y: esc.y + ra.y },
        b: { x: esc.x + rb.x, y: esc.y + rb.y },
      });
    }
  }
  return segments;
}

/**
 * Toggles an active escapement mechanism between `'entry-locked'` and `'exit-released'`.
 *
 * @param {ReturnType<typeof createEscapementMechanism>} escapement
 */
export function toggleEscapement(escapement) {
  if (!escapement || !escapement.active) {
    return {
      toggled: false,
      previousState: escapement?.state ?? STATE_LOCKED,
      state: escapement?.state ?? STATE_LOCKED,
    };
  }
  const previousState = escapement.state;
  const nextState = previousState === STATE_LOCKED ? STATE_RELEASED : STATE_LOCKED;
  escapement.state = nextState;
  return {
    toggled: true,
    previousState,
    state: nextState,
  };
}

/**
 * Restores a single escapement mechanism to its initial state.
 *
 * @param {ReturnType<typeof createEscapementMechanism>} escapement
 */
export function resetEscapement(escapement) {
  if (!escapement || !escapement.initial) {
    return escapement;
  }
  escapement.state = escapement.initial.state;
  escapement.active = escapement.initial.active;
  return escapement;
}

/**
 * Restores all escapement mechanisms in a collection to their initial states.
 *
 * @param {Array<ReturnType<typeof createEscapementMechanism>>} escapements
 */
export function resetEscapements(escapements) {
  if (!Array.isArray(escapements)) {
    return escapements;
  }
  for (const escapement of escapements) {
    resetEscapement(escapement);
  }
  return escapements;
}

/**
 * Finds the closest active escapement mechanism within hit radius of canvas point (x, y).
 *
 * @param {Array<ReturnType<typeof createEscapementMechanism>>} escapements
 * @param {number} x
 * @param {number} y
 */
export function findEscapementAtPoint(escapements, x, y) {
  if (!Array.isArray(escapements) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  let closest = null;
  let closestDist = Infinity;

  for (const esc of escapements) {
    if (!esc || !esc.active) {
      continue;
    }
    const maxRadius = esc.hitRadius ?? 32;
    const pivotDist = Math.hypot(x - esc.x, y - esc.y);
    let minDist = pivotDist;
    const segments = getEscapementOccluderSegments(esc);
    for (const seg of segments) {
      minDist = Math.min(minDist, pointToSegmentDistance(x, y, seg.a, seg.b));
    }

    if (minDist <= maxRadius && minDist < closestDist) {
      closestDist = minDist;
      closest = esc;
    }
  }

  return closest;
}
