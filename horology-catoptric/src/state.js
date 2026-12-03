export { getGravityState as getStateGravityInfo } from './gravity.js';

export const ADVENTURES = Object.freeze({
  MAIN: 'main',
  SECRET: 'secret',
});

/**
 * Returns whether the given value is a supported adventure identifier.
 *
 * @param {unknown} value
 * @returns {value is 'main' | 'secret'}
 */
export function isValidAdventure(value) {
  return value === ADVENTURES.MAIN || value === ADVENTURES.SECRET;
}

/**
 * Normalizes an adventure identifier, defaulting safely to Main Adventure.
 *
 * @param {unknown} adventure
 * @returns {'main' | 'secret'}
 */
export function normalizeAdventure(adventure) {
  return isValidAdventure(adventure) ? adventure : ADVENTURES.MAIN;
}

/**
 * Creates a fresh initial game state for Horology Catoptric.
 *
 * @param {{ adventure?: 'main' | 'secret' } | 'main' | 'secret'} [options]
 * @returns {{
 *   adventure: 'main' | 'secret',
 *   currentLevel: number,
 *   status: string,
 *   actions: number,
 *   gravityDirection: number,
 *   reflectors: Array,
 *   hazards: Array,
 *   receivers: Array
 * }} Initial game state object.
 */
export function createInitialState(options = {}) {
  const requestedAdventure = typeof options === 'string' ? options : options?.adventure;
  return {
    adventure: normalizeAdventure(requestedAdventure),
    currentLevel: 1,
    status: 'playing',
    actions: 0,
    gravityDirection: 0,
    reflectors: [],
    hazards: [],
    receivers: [],
  };
}
