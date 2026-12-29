/**
 * Light beam data helpers for catoptric ray tracing.
 */

export const BEAM_TYPES = Object.freeze({
  GOLDEN: 'golden',
  RUBY: 'ruby',
  SAPPHIRE: 'sapphire',
});

/**
 * Create a traced beam segment record.
 * @param {object} params
 * @param {{x: number, y: number}} params.start
 * @param {{x: number, y: number}} params.end
 * @param {string} params.color
 * @param {number} params.intensity
 * @param {number} params.depth
 * @param {string | null} [params.hitId]
 * @param {string | null} [params.hitType]
 */
export function createBeamSegment({
  start,
  end,
  color,
  intensity,
  depth,
  hitId = null,
  hitType = null,
}) {
  return { start, end, color, intensity, depth, hitId, hitType };
}
