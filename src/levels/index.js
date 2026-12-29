import { level01Chronometer } from './level01_chronometer.js';

export const LEVELS = [level01Chronometer];

/**
 * Retrieve a level definition by its id.
 * @param {string} id
 */
export function getLevelById(id) {
  return LEVELS.find((lvl) => lvl.id === id) ?? null;
}
