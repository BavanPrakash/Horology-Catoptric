import { OPTICS } from '@/core/constants.js';
import { add, cross, dot, lengthSq, normalize, scale, sub } from './vec2.js';

/**
 * Compute intersection between a ray (origin + t * dir, t >= minT)
 * and a line segment from p1 to p2.
 * Returns { t, u, point, normal } or null.
 */
export function intersectRaySegment(origin, dir, p1, p2, minT = OPTICS.EPSILON) {
  const v = sub(p2, p1);
  const denom = cross(dir, v);
  if (Math.abs(denom) < 1e-8) return null;

  const qMinusP = sub(p1, origin);
  const t = cross(qMinusP, v) / denom;
  const u = cross(qMinusP, dir) / denom;

  if (t < minT || u < 0 || u > 1) return null;

  const point = add(origin, scale(dir, t));
  let normal = normalize({ x: -v.y, y: v.x });
  // Ensure normal opposes the incoming ray direction.
  if (dot(normal, dir) > 0) {
    normal = scale(normal, -1);
  }

  return { t, u, point, normal };
}

/**
 * Compute closest intersection between a ray and a circle.
 * Returns { t, point, normal } or null.
 */
export function intersectRayCircle(origin, dir, center, radius, minT = OPTICS.EPSILON) {
  const oc = sub(origin, center);
  const b = dot(oc, dir);
  const c = dot(oc, oc) - radius * radius;
  const discriminant = b * b - c;
  if (discriminant < 0) return null;

  const sqrtD = Math.sqrt(discriminant);
  let t = -b - sqrtD;
  if (t < minT) {
    t = -b + sqrtD;
    if (t < minT) return null;
  }

  const point = add(origin, scale(dir, t));
  const normal = normalize(sub(point, center));
  return { t, point, normal };
}

/**
 * Shortest distance from a point to a finite line segment.
 */
export function pointToSegmentDistance(point, p1, p2) {
  const seg = sub(p2, p1);
  const lenSq = lengthSq(seg);
  if (lenSq === 0) return Math.hypot(point.x - p1.x, point.y - p1.y);
  const t = Math.max(0, Math.min(1, dot(sub(point, p1), seg) / lenSq));
  const proj = add(p1, scale(seg, t));
  return Math.hypot(point.x - proj.x, point.y - proj.y);
}

/**
 * Wrap any angle in radians into (-PI, PI].
 */
export function normalizeAngle(radians) {
  let a = radians;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

/**
 * Compute the two endpoints of a centered segment given center, length, and angle.
 */
export function segmentEndpoints(x, y, length, angle) {
  const half = length * 0.5;
  const dx = Math.cos(angle) * half;
  const dy = Math.sin(angle) * half;
  return {
    p1: { x: x - dx, y: y - dy },
    p2: { x: x + dx, y: y + dy },
  };
}
