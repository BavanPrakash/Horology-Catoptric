const EPSILON = 1e-9;

function assertFiniteVec(v) {
  if (
    !v ||
    typeof v.x !== 'number' ||
    typeof v.y !== 'number' ||
    !Number.isFinite(v.x) ||
    !Number.isFinite(v.y)
  ) {
    throw new Error('Invalid 2D vector: expected finite numeric { x, y }.');
  }
}

/**
 * Computes the dot product of two 2D vectors.
 *
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @returns {number}
 */
export function dot(a, b) {
  assertFiniteVec(a);
  assertFiniteVec(b);
  return a.x * b.x + a.y * b.y;
}

/**
 * Computes the Euclidean magnitude of a 2D vector.
 *
 * @param {{ x: number, y: number }} v
 * @returns {number}
 */
export function vecLength(v) {
  assertFiniteVec(v);
  return Math.hypot(v.x, v.y);
}

/**
 * Returns a unit-length copy of a 2D vector.
 * Throws if the vector is invalid or zero-length.
 *
 * @param {{ x: number, y: number }} v
 * @returns {{ x: number, y: number }}
 */
export function normalizeVec(v) {
  const len = vecLength(v);
  if (len <= EPSILON) {
    throw new Error('Cannot normalize zero-length or invalid 2D vector.');
  }
  return { x: v.x / len, y: v.y / len };
}

/**
 * Reflects an incoming direction vector across a surface normal:
 * R = D - 2 * (D · N) * N.
 *
 * @param {{ x: number, y: number }} incident
 * @param {{ x: number, y: number }} normal
 * @returns {{ x: number, y: number }}
 */
export function reflectVector(incident, normal) {
  const d = normalizeVec(incident);
  const n = normalizeVec(normal);
  const projection = d.x * n.x + d.y * n.y;
  const reflected = {
    x: d.x - 2 * projection * n.x,
    y: d.y - 2 * projection * n.y,
  };
  return normalizeVec(reflected);
}

/**
 * Computes the intersection of a 2D ray (origin + t * dir) with a line segment [a, b].
 *
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} dir
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @param {{ minT?: number, maxT?: number }} [options]
 * @returns {{ t: number, u: number, point: { x: number, y: number }, normal: { x: number, y: number } } | null}
 */
export function intersectRaySegment(origin, dir, a, b, options = {}) {
  const minT = options.minT ?? 1e-4;
  const maxT = options.maxT ?? Infinity;

  assertFiniteVec(origin);
  assertFiniteVec(a);
  assertFiniteVec(b);
  const d = normalizeVec(dir);

  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const segLen = Math.hypot(sx, sy);
  if (segLen <= EPSILON) {
    return null;
  }

  const denom = d.x * sy - d.y * sx;
  if (Math.abs(denom) <= EPSILON) {
    return null;
  }

  const ox = origin.x - a.x;
  const oy = origin.y - a.y;

  const t = (oy * sx - ox * sy) / denom;
  const u = (oy * d.x - ox * d.y) / denom;

  if (t < minT || t > maxT || u < -1e-9 || u > 1 + 1e-9) {
    return null;
  }

  let nx = -sy / segLen;
  let ny = sx / segLen;
  if (nx * d.x + ny * d.y > 0) {
    nx = -nx;
    ny = -ny;
  }

  return {
    t,
    u: Math.min(1, Math.max(0, u)),
    point: {
      x: origin.x + t * d.x,
      y: origin.y + t * d.y,
    },
    normal: { x: nx, y: ny },
  };
}

/**
 * Computes the closest valid intersection of a 2D ray (origin + t * dir) with a circle.
 *
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} dir
 * @param {{ x: number, y: number }} center
 * @param {number} radius
 * @param {{ minT?: number, maxT?: number }} [options]
 * @returns {{ t: number, point: { x: number, y: number }, normal: { x: number, y: number } } | null}
 */
export function intersectRayCircle(origin, dir, center, radius, options = {}) {
  const minT = options.minT ?? 1e-4;
  const maxT = options.maxT ?? Infinity;

  assertFiniteVec(origin);
  assertFiniteVec(center);
  if (typeof radius !== 'number' || !Number.isFinite(radius) || radius <= EPSILON) {
    return null;
  }

  const d = normalizeVec(dir);
  const fx = origin.x - center.x;
  const fy = origin.y - center.y;

  const halfB = fx * d.x + fy * d.y;
  const c = fx * fx + fy * fy - radius * radius;
  const discriminant = halfB * halfB - c;

  if (discriminant < 0) {
    return null;
  }

  const sqrtD = Math.sqrt(discriminant);
  const t1 = -halfB - sqrtD;
  const t2 = -halfB + sqrtD;

  let t = null;
  if (t1 >= minT && t1 <= maxT) {
    t = t1;
  } else if (t2 >= minT && t2 <= maxT) {
    t = t2;
  }

  if (t === null) {
    return null;
  }

  const point = {
    x: origin.x + t * d.x,
    y: origin.y + t * d.y,
  };

  let normal = normalizeVec({
    x: point.x - center.x,
    y: point.y - center.y,
  });
  if (normal.x * d.x + normal.y * d.y > 0) {
    normal = { x: -normal.x, y: -normal.y };
  }

  return { t, point, normal };
}
