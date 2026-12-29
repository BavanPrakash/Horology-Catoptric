import { level01Chronometer } from './level01_chronometer.js';
import { level02Bifurcation } from './level02_bifurcation.js';
import { level03Shutter } from './level03_shutter.js';
import { level04Pendulum } from './level04_pendulum.js';
import { level05Mainspring } from './level05_mainspring.js';

export const LEVELS = [
  level01Chronometer,
  level02Bifurcation,
  level03Shutter,
  level04Pendulum,
  level05Mainspring,
];

/**
 * Retrieve a level definition by its id.
 * @param {string} id
 */
export function getLevelById(id) {
  return LEVELS.find((lvl) => lvl.id === id) ?? null;
}
