import { level01Chronometer } from './level01_chronometer.js';
import { level02Bifurcation } from './level02_bifurcation.js';
import { level03Shutter } from './level03_shutter.js';
import { level04Pendulum } from './level04_pendulum.js';
import { level05Mainspring } from './level05_mainspring.js';
import { level06Polarity } from './level06_polarity.js';
import { level07GrandChronometer } from './level07_grand_chronometer.js';
import { level08SlippingMainspring } from './level08_slipping_mainspring.js';
import { level09CathedralArray } from './level09_cathedral_array.js';
import { level10BrokenEscapement } from './level10_broken_escapement.js';
import { level11PlumbBob } from './level11_plumb_bob.js';
import { level12ZenithDial } from './level12_zenith_dial.js';
import { level13GravityClock } from './level13_gravity_clock.js';
import { level14SovereignChronometer } from './level14_sovereign_chronometer.js';
import { level15PerpetualHeart } from './level15_perpetual_heart.js';

export const LEVELS = [
  level01Chronometer,
  level02Bifurcation,
  level03Shutter,
  level04Pendulum,
  level05Mainspring,
  level06Polarity,
  level07GrandChronometer,
  level08SlippingMainspring,
  level09CathedralArray,
  level10BrokenEscapement,
  level11PlumbBob,
  level12ZenithDial,
  level13GravityClock,
  level14SovereignChronometer,
  level15PerpetualHeart,
];

/**
 * Retrieve a level definition by its id.
 * @param {string} id
 */
export function getLevelById(id) {
  return LEVELS.find((lvl) => lvl.id === id) ?? null;
}
