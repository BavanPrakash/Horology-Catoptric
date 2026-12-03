import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from '../config.js';
import { createSunSource } from '../light.js';
import { ADVENTURES } from '../state.js';
import { createTimerConfig, getLevelTimeLimitSeconds } from '../timer.js';

const SECRET_CHAMBER_SPECS = Object.freeze([
  Object.freeze({
    id: 1,
    name: 'The Forgotten Sanctuary',
    difficulty: 'Initiate',
  }),
  Object.freeze({
    id: 2,
    name: 'The Crystal Abyss',
    difficulty: 'Adept',
  }),
  Object.freeze({
    id: 3,
    name: 'The Forgotten Oracle',
    difficulty: 'Arcane',
  }),
  Object.freeze({
    id: 4,
    name: 'The Void Chamber',
    difficulty: 'Master',
  }),
  Object.freeze({
    id: 5,
    name: 'The Eternal Sanctum',
    difficulty: 'Grandmaster',
  }),
]);

const SPEC_BY_ID = new Map(SECRET_CHAMBER_SPECS.map((spec) => [spec.id, spec]));

export const SECRET_CHAMBER_IDS = Object.freeze(SECRET_CHAMBER_SPECS.map((spec) => spec.id));

/**
 * Validates whether the provided value matches one of the five Secret Chamber IDs.
 *
 * @param {unknown} chamberId
 * @returns {boolean}
 */
export function isValidSecretChamberId(chamberId) {
  return Number.isInteger(chamberId) && SPEC_BY_ID.has(chamberId);
}

function assertValidSecretChamberId(chamberId) {
  if (!isValidSecretChamberId(chamberId)) {
    throw new RangeError(
      `Invalid Secret Chamber ID: ${String(chamberId)}. Supported Secret Chambers: ${SECRET_CHAMBER_IDS.join(', ')}.`
    );
  }
}

function buildSecretChamberConfig(spec) {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;
  const timer = createTimerConfig({
    adventure: ADVENTURES.SECRET,
    chamberId: spec.id,
  });

  return {
    id: spec.id,
    name: spec.name,
    adventure: ADVENTURES.SECRET,
    difficulty: spec.difficulty,
    timeLimitSeconds: timer.timeLimitSeconds,
    timer,
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    sunSource: createSunSource({
      x: cx - innerRadius * 0.65,
      y: cy - innerRadius * 0.25,
      direction: { x: 1, y: 0 },
      maxLength: 1200,
      maxReflections: 10,
      intensity: 1,
    }),
    reflectors: [],
    receivers: [],
    obstacles: [],
    decorativeObjects: [],
  };
}

/**
 * Returns a fresh foundation configuration for the requested Secret Chamber (1–5).
 * Rejects invalid chamber IDs with a RangeError without altering internal registry state.
 *
 * @param {number} chamberId
 */
export function getSecretChamberConfig(chamberId) {
  assertValidSecretChamberId(chamberId);
  return buildSecretChamberConfig(SPEC_BY_ID.get(chamberId));
}

/**
 * Returns fresh foundation configuration objects for all five Secret Chambers in sequence.
 */
export function getAllSecretChamberConfigs() {
  return SECRET_CHAMBER_SPECS.map((spec) => buildSecretChamberConfig(spec));
}

/**
 * Returns lightweight metadata for a Secret Chamber, or null if the ID is invalid.
 *
 * @param {unknown} chamberId
 */
export function getSecretChamberMetadata(chamberId) {
  if (!isValidSecretChamberId(chamberId)) {
    return null;
  }
  const spec = SPEC_BY_ID.get(chamberId);
  const timer = createTimerConfig({
    adventure: ADVENTURES.SECRET,
    chamberId: spec.id,
  });
  return {
    id: spec.id,
    name: spec.name,
    adventure: ADVENTURES.SECRET,
    difficulty: spec.difficulty,
    timeLimitSeconds: getLevelTimeLimitSeconds(spec.id, ADVENTURES.SECRET),
    timer,
  };
}

/**
 * Returns a fresh copy of the supported Secret Chamber IDs [1, 2, 3, 4, 5].
 */
export function getSecretChamberIds() {
  return [...SECRET_CHAMBER_IDS];
}

/**
 * Creates a standalone Secret Chambers registry facade matching the project's
 * manager conventions without modifying the Main Adventure level registry.
 */
export function createSecretLevelRegistry() {
  return {
    getChamberConfig: getSecretChamberConfig,
    getAllChambers: getAllSecretChamberConfigs,
    getSupportedChamberIds: getSecretChamberIds,
    isValidChamberId: isValidSecretChamberId,
    getChamberMetadata: getSecretChamberMetadata,
  };
}
