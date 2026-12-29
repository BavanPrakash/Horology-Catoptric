/**
 * Immutable 2D vector utilities used by the optics ray tracer and geometry layer.
 */

export const vec2 = (x = 0, y = 0) => ({ x, y });

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });

export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });

export const scale = (v, s) => ({ x: v.x * s, y: v.y * s });

export const dot = (a, b) => a.x * b.x + a.y * b.y;

export const cross = (a, b) => a.x * b.y - a.y * b.x;

export const lengthSq = (v) => v.x * v.x + v.y * v.y;

export const length = (v) => Math.hypot(v.x, v.y);

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const normalize = (v) => {
  const len = Math.hypot(v.x, v.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
};

export const perp = (v) => ({ x: -v.y, y: v.x });

export const rotate = (v, radians) => {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
};

export const fromAngle = (radians) => ({ x: Math.cos(radians), y: Math.sin(radians) });

/**
 * Reflect direction vector `dir` across a unit surface normal `normal`.
 * Uses R = D - 2 (D · N) N.
 */
export const reflect = (dir, normal) => {
  const n = normalize(normal);
  const k = 2 * dot(dir, n);
  return normalize({ x: dir.x - k * n.x, y: dir.y - k * n.y });
};

export const lerp = (a, b, t) => a + (b - a) * t;

export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
