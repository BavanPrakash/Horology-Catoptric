import { WORLD } from '@/core/constants.js';
import { add, dot, lengthSq, normalize, scale, sub } from './vec2.js';

/**
 * Default inner pocket-watch bezel bounds inside the 1280×720 stage.
 */
export const DEFAULT_WORLD_BOUNDS = Object.freeze({
  minX: 38,
  minY: 38,
  maxX: WORLD.WIDTH - 38,
  maxY: WORLD.HEIGHT - 38,
});

/**
 * Clamp a circular entity strictly inside rectangular environmental bounds.
 * Returns { x, y, hit, normal }.
 */
export function resolveCircleBounds(x, y, radius, bounds = DEFAULT_WORLD_BOUNDS) {
  let nx = x;
  let ny = y;
  let hit = false;
  let normalX = 0;
  let normalY = 0;

  if (nx - radius < bounds.minX) {
    nx = bounds.minX + radius;
    hit = true;
    normalX = 1;
  } else if (nx + radius > bounds.maxX) {
    nx = bounds.maxX - radius;
    hit = true;
    normalX = -1;
  }

  if (ny - radius < bounds.minY) {
    ny = bounds.minY + radius;
    hit = true;
    normalY = 1;
  } else if (ny + radius > bounds.maxY) {
    ny = bounds.maxY - radius;
    hit = true;
    normalY = -1;
  }

  const normal = hit ? normalize({ x: normalX, y: normalY }) : { x: 0, y: 0 };
  return { x: nx, y: ny, hit, normal };
}

/**
 * Push a circle out of another solid circle.
 * Returns { x, y, hit, normal }.
 */
export function resolveCircleCircle(x, y, radius, cx, cy, cr) {
  const dx = x - cx;
  const dy = y - cy;
  const minDist = radius + cr;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return { x, y, hit: false, normal: { x: 0, y: 0 } };
  }

  const dist = Math.sqrt(distSq);
  // Deterministic push direction if centers overlap exactly
  const nx = dist > 1e-6 ? dx / dist : 1;
  const ny = dist > 1e-6 ? dy / dist : 0;
  const overlap = minDist - dist;

  return {
    x: x + nx * overlap,
    y: y + ny * overlap,
    hit: true,
    normal: { x: nx, y: ny },
  };
}

/**
 * Push a circle out of a thick line segment (capsule) representing a brass wall or bulkhead.
 * Naturally supports smooth sliding along vertical, horizontal, and angled walls plus rounded caps.
 * Returns { x, y, hit, normal }.
 */
export function resolveCircleSegment(x, y, radius, p1, p2, halfThickness = 11) {
  const seg = sub(p2, p1);
  const segLenSq = lengthSq(seg);
  const p = { x, y };

  let t = 0;
  if (segLenSq > 1e-8) {
    t = Math.max(0, Math.min(1, dot(sub(p, p1), seg) / segLenSq));
  }
  const closest = add(p1, scale(seg, t));
  return resolveCircleCircle(x, y, radius, closest.x, closest.y, halfThickness);
}

/**
 * Iteratively resolve a moving circle against world bounds, thick walls, and circular obstacles.
 * Multiple passes ensure smooth corner resolution with zero jitter or snagging.
 *
 * @param {object} params
 * @param {number} params.x
 * @param {number} params.y
 * @param {number} params.radius
 * @param {object} [params.bounds]
 * @param {Array<{p1: {x:number,y:number}, p2: {x:number,y:number}, thickness?: number, enabled?: boolean}>} [params.walls]
 * @param {Array<{x: number, y: number, radius: number}>} [params.circles]
 * @param {number} [params.iterations]
 */
export function resolvePlayerCollisions({
  x,
  y,
  radius,
  bounds = DEFAULT_WORLD_BOUNDS,
  walls = [],
  circles = [],
  iterations = 3,
}) {
  let px = x;
  let py = y;
  let boundaryHit = false;
  let obstacleHit = false;
  let lastNormal = { x: 0, y: 0 };

  for (let iter = 0; iter < iterations; iter += 1) {
    for (const wall of walls) {
      if (wall.enabled === false) continue;
      const halfThickness = (wall.thickness ?? 22) * 0.5;
      const res = resolveCircleSegment(px, py, radius, wall.p1, wall.p2, halfThickness);
      if (res.hit) {
        px = res.x;
        py = res.y;
        obstacleHit = true;
        lastNormal = res.normal;
      }
    }

    for (const circle of circles) {
      const res = resolveCircleCircle(px, py, radius, circle.x, circle.y, circle.radius);
      if (res.hit) {
        px = res.x;
        py = res.y;
        obstacleHit = true;
        lastNormal = res.normal;
      }
    }

    const bRes = resolveCircleBounds(px, py, radius, bounds);
    if (bRes.hit) {
      px = bRes.x;
      py = bRes.y;
      boundaryHit = true;
      lastNormal = bRes.normal;
    }
  }

  return {
    x: px,
    y: py,
    boundaryHit,
    obstacleHit,
    collided: boundaryHit || obstacleHit,
    normal: lastNormal,
  };
}
