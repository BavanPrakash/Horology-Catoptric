export { getGravityState as getStateGravityInfo } from './gravity.js';

/**
 * Creates a fresh initial game state for Horology Catoptric.
 * Kept minimal and extensible for future levels and mechanics.
 *
 * @returns {{
 *   currentLevel: number,
 *   status: string,
 *   actions: number,
 *   gravityDirection: number,
 *   reflectors: Array,
 *   hazards: Array,
 *   receivers: Array
 * }} Initial game state object.
 */
export function createInitialState() {
  return {
    currentLevel: 1,
    status: 'playing',
    actions: 0,
    gravityDirection: 0,
    reflectors: [],
    hazards: [],
    receivers: [],
  };
}
