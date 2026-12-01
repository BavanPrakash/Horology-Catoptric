import { intersectRaySegment } from './physics.js';

export const DEFAULT_ROTATION_STEP = Math.PI / 36; // 5 degrees
export const DEFAULT_MIN_ANGLE = -Math.PI / 2;
export const DEFAULT_MAX_ANGLE = Math.PI / 2;

/**
 * Creates a reflector surface descriptor.
 *
 * @param {{
 *   id: string,
 *   x: number,
 *   y: number,
 *   angle?: number,
 *   minAngle?: number,
 *   maxAngle?: number,
 *   rotationStep?: number,
 *   length?: number,
 *   thickness?: number,
 *   active?: boolean,
 *   reflectivity?: number
 * }} config
 */
export function createReflector({
  id,
  x,
  y,
  angle = 0,
  minAngle = DEFAULT_MIN_ANGLE,
  maxAngle = DEFAULT_MAX_ANGLE,
  rotationStep = DEFAULT_ROTATION_STEP,
  length = 80,
  thickness = 8,
  active = true,
  reflectivity = 1,
}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Reflector requires a non-empty string id.');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Reflector requires finite numeric x and y coordinates.');
  }

  return {
    id,
    x,
    y,
    angle: Math.max(minAngle, Math.min(maxAngle, angle)),
    minAngle,
    maxAngle,
    rotationStep,
    length,
    thickness,
    active: Boolean(active),
    reflectivity: Math.max(0, Math.min(1, reflectivity)),
    reflective: reflectivity > 0,
  };
}

/**
 * Computes the two world-space endpoints of a flat reflector segment.
 *
 * @param {ReturnType<typeof createReflector>} reflector
 * @returns {{ a: { x: number, y: number }, b: { x: number, y: number } }}
 */
export function getReflectorEndpoints(reflector) {
  const half = reflector.length / 2;
  const dx = Math.cos(reflector.angle) * half;
  const dy = Math.sin(reflector.angle) * half;

  return {
    a: { x: reflector.x - dx, y: reflector.y - dy },
    b: { x: reflector.x + dx, y: reflector.y + dy },
  };
}

/**
 * Tests intersection between a 2D ray and an active reflector surface.
 *
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} dir
 * @param {ReturnType<typeof createReflector>} reflector
 * @param {{ minT?: number, maxT?: number }} [options]
 */
export function intersectRayReflector(origin, dir, reflector, options = {}) {
  if (!reflector || !reflector.active || reflector.reflectivity <= 0) {
    return null;
  }

  const { a, b } = getReflectorEndpoints(reflector);
  const hit = intersectRaySegment(origin, dir, a, b, options);
  if (!hit) {
    return null;
  }

  return {
    ...hit,
    kind: 'reflector',
    reflector,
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
  const projX = a.x + t * vx;
  const projY = a.y + t * vy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Finds the closest active reflector within hitRadius of canvas coordinates (x, y).
 *
 * @param {Array<ReturnType<typeof createReflector>>} reflectors
 * @param {number} x
 * @param {number} y
 * @param {number} [hitRadius=36]
 */
export function findReflectorAtPoint(reflectors, x, y, hitRadius = 36) {
  if (!Array.isArray(reflectors) || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  let closest = null;
  let closestDist = hitRadius;

  for (const reflector of reflectors) {
    if (!reflector || !reflector.active) {
      continue;
    }
    const { a, b } = getReflectorEndpoints(reflector);
    const dist = pointToSegmentDistance(x, y, a, b);
    if (dist <= closestDist) {
      closestDist = dist;
      closest = reflector;
    }
  }

  return closest;
}

/**
 * Rotates a reflector by deltaAngle while clamping to its valid angle limits.
 *
 * @param {ReturnType<typeof createReflector>} reflector
 * @param {number} deltaAngle
 * @returns {{ rotated: boolean, previousAngle: number, angle: number }}
 */
export function rotateReflector(reflector, deltaAngle) {
  if (!reflector || !reflector.active || !Number.isFinite(deltaAngle)) {
    return {
      rotated: false,
      previousAngle: reflector?.angle ?? 0,
      angle: reflector?.angle ?? 0,
    };
  }

  const previousAngle = reflector.angle;
  const minAngle = reflector.minAngle ?? DEFAULT_MIN_ANGLE;
  const maxAngle = reflector.maxAngle ?? DEFAULT_MAX_ANGLE;
  const clamped = Math.max(minAngle, Math.min(maxAngle, previousAngle + deltaAngle));

  if (Math.abs(clamped - previousAngle) <= 1e-12) {
    return { rotated: false, previousAngle, angle: previousAngle };
  }

  reflector.angle = clamped;
  return { rotated: true, previousAngle, angle: clamped };
}
