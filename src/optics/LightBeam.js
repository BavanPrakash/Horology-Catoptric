/**
 * Light beam data helpers for catoptric ray tracing.
 */

export const BEAM_TYPES = Object.freeze({
  GOLDEN: 'golden',
  RUBY: 'ruby',
  SAPPHIRE: 'sapphire',
});

/**
 * Create a traced beam segment record including direction & length metadata
 * used by the renderer for directional photon flow and angle indicators.
 * @param {object} params
 * @param {{x: number, y: number}} params.start
 * @param {{x: number, y: number}} params.end
 * @param {{x: number, y: number}} [params.dir]
 * @param {string} params.color
 * @param {number} params.intensity
 * @param {number} params.depth
 * @param {string | null} [params.hitId]
 * @param {string | null} [params.hitType]
 */
export function createBeamSegment({
  start,
  end,
  dir = null,
  color,
  intensity,
  depth,
  hitId = null,
  hitType = null,
}) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  const unitDir = dir ?? (len > 0 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 });
  return {
    start,
    end,
    dir: unitDir,
    length: len,
    color,
    intensity,
    depth,
    hitId,
    hitType,
  };
}
