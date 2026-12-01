import { intersectRaySegment } from './physics.js';

/**
 * Creates a reflector surface descriptor.
 *
 * @param {{
 *   id: string,
 *   x: number,
 *   y: number,
 *   angle?: number,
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
    angle,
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
