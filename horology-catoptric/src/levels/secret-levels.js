import { DARK_FANTASY_THEME, DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from '../config.js';
import { DEFAULT_GRAVITY_CONFIG, createGravityBody } from '../gravity.js';
import { createMainspringHazard } from '../hazards/mainspring.js';
import { createSunSource } from '../light.js';
import { createEscapementMechanism } from '../mechanisms/escapement.js';
import { createMasterMechanism } from '../mechanisms/master-mechanism.js';
import { createReceiver } from '../receivers.js';
import { DEFAULT_ROTATION_STEP, createReflector } from '../reflectors.js';
import { getSecretChamberRelicConfig } from '../secret-relics.js';
import { ADVENTURES } from '../state.js';
import { createTimerConfig, getLevelTimeLimitSeconds } from '../timer.js';

const SECRET_CHAMBER_SPECS = Object.freeze([
  Object.freeze({
    id: 1,
    name: 'The Forgotten Sanctuary',
    difficulty: 'Initiate',
    objective: 'Guide the arcane beam around the Sanctuary Altar into the SANCTUM door.',
  }),
  Object.freeze({
    id: 2,
    name: 'The Crystal Abyss',
    difficulty: 'Adept',
    objective: 'Refract the beam across 3 crystal mirrors to awaken ABYSS while avoiding the Void Shard.',
  }),
  Object.freeze({
    id: 3,
    name: 'The Forgotten Oracle',
    difficulty: 'Arcane',
    objective: 'Unseal RUNE GATE and align all 4 mirrors around the Obelisk to reach ORACLE.',
  }),
  Object.freeze({
    id: 4,
    name: 'The Void Chamber',
    difficulty: 'Master',
    objective: 'Align the 4 void mirrors across shifting gravity without touching Void Rifts.',
  }),
  Object.freeze({
    id: 5,
    name: 'The Eternal Sanctum',
    difficulty: 'Grandmaster',
    objective: 'Align Beam, open SANCTUM GATE, set UP Gravity, and seat the Void Orb in the NW Seal.',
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

function createBaseChamberLayout(spec) {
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
    theme: 'dark-fantasy',
    difficulty: spec.difficulty,
    objective: spec.objective,
    timeLimitSeconds: timer.timeLimitSeconds,
    timer,
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    relic: getSecretChamberRelicConfig(spec.id),
  };
}

function buildChamber1(base) {
  return {
    ...base,
    sunSource: createSunSource({
      x: 332,
      y: 236,
      direction: { x: 1, y: 0 },
      maxLength: 1100,
      maxReflections: 8,
      intensity: 1,
    }),
    reflectors: [
      {
        ...createReflector({
          id: 'secret1-reflector-1',
          x: 424,
          y: 236,
          angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 -> +45 (+3 CW)
          length: 60,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'I',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
      {
        ...createReflector({
          id: 'secret1-reflector-2',
          x: 424,
          y: 404,
          angle: Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // +55 -> +45 (-2 CCW)
          length: 60,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'II',
        accentColor: DARK_FANTASY_THEME.arcaneViolet,
      },
      {
        ...createReflector({
          id: 'secret1-reflector-3',
          x: 578,
          y: 404,
          angle: -Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // -60 -> -45 (+3 CW)
          length: 60,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'III',
        accentColor: DARK_FANTASY_THEME.crystalAmethyst,
      },
    ],
    receivers: [
      {
        ...createReceiver({
          id: 'secret1-receiver-1',
          x: 578,
          y: 242,
          radius: 22,
        }),
        label: 'SANCTUM',
        kind: 'ancient-door',
      },
    ],
    obstacles: [
      {
        id: 's1-sanctuary-altar',
        kind: 'stone-monolith',
        x: 468,
        y: 214,
        width: 64,
        height: 54,
        label: 'Sanctuary Altar',
      },
      {
        id: 's1-south-step',
        kind: 'stone-monolith',
        x: 458,
        y: 444,
        width: 84,
        height: 18,
        label: 'Runic Step',
      },
    ],
    decorativeObjects: [
      { id: 's1-rune-center', kind: 'rune-sigil', x: 500, y: 326, radius: 34, speed: 0.16, color: DARK_FANTASY_THEME.arcaneBlue },
      { id: 's1-crystal-nw', kind: 'crystal-cluster', x: 360, y: 318, radius: 18, color: DARK_FANTASY_THEME.arcaneViolet },
      { id: 's1-crystal-se', kind: 'crystal-cluster', x: 632, y: 342, radius: 16, color: DARK_FANTASY_THEME.arcaneBlue },
    ],
  };
}

function buildChamber2(base) {
  return {
    ...base,
    gravityBody: createGravityBody({
      id: 's2-abyss-orb',
      x: 503,
      y: 328,
      radius: 11,
      gravityScale: 0.85,
    }),
    sunSource: createSunSource({
      x: 334,
      y: 404,
      direction: { x: 1, y: 0 },
      maxLength: 1200,
      maxReflections: 10,
      intensity: 1,
    }),
    reflectors: [
      {
        ...createReflector({
          id: 'secret2-reflector-1',
          x: 426,
          y: 404,
          angle: -Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // -30 -> -45 (-3 CCW)
          length: 56,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'I',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
      {
        ...createReflector({
          id: 'secret2-reflector-2',
          x: 426,
          y: 224,
          angle: -Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // -55 -> -45 (+2 CW)
          length: 56,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'II',
        accentColor: DARK_FANTASY_THEME.crystalSapphire,
      },
      {
        ...createReflector({
          id: 'secret2-reflector-3',
          x: 580,
          y: 224,
          angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 -> +45 (+3 CW)
          length: 56,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'III',
        accentColor: DARK_FANTASY_THEME.arcaneViolet,
      },
    ],
    receivers: [
      {
        ...createReceiver({
          id: 'secret2-receiver-1',
          x: 580,
          y: 382,
          radius: 22,
        }),
        label: 'ABYSS',
        kind: 'ancient-door',
      },
    ],
    hazards: [
      {
        ...createMainspringHazard({
          id: 'secret2-hazard-1',
          x: 503,
          y: 274,
          radius: 13,
          axis: 'horizontal',
          speed: 58,
          min: 459,
          max: 547,
          direction: 1,
        }),
        kind: 'void-hazard',
        label: 'VOID SHARD',
      },
    ],
    obstacles: [
      {
        id: 's2-abyss-shelf',
        kind: 'stone-monolith',
        x: 466,
        y: 360,
        width: 74,
        height: 18,
        label: 'Abyss Shelf',
      },
      {
        id: 's2-crown-arch',
        kind: 'stone-monolith',
        x: 466,
        y: 170,
        width: 74,
        height: 18,
        label: 'Crystal Arch',
      },
    ],
    decorativeObjects: [
      { id: 's2-crystal-w', kind: 'crystal-cluster', x: 344, y: 278, radius: 22, color: DARK_FANTASY_THEME.crystalAmethyst },
      { id: 's2-crystal-e', kind: 'crystal-cluster', x: 634, y: 298, radius: 20, color: DARK_FANTASY_THEME.arcaneBlue },
      { id: 's2-rune-south', kind: 'rune-sigil', x: 503, y: 454, radius: 24, speed: -0.2, color: DARK_FANTASY_THEME.arcaneViolet },
    ],
  };
}

function buildChamber3(base) {
  return {
    ...base,
    gravityBody: createGravityBody({
      id: 's3-oracle-orb',
      x: 364,
      y: 332,
      radius: 11,
      gravityScale: 0.9,
    }),
    sunSource: createSunSource({
      x: 332,
      y: 232,
      direction: { x: 1, y: 0 },
      maxLength: 1500,
      maxReflections: 12,
      intensity: 1,
    }),
    reflectors: [
      {
        ...createReflector({
          id: 'secret3-reflector-1',
          x: 424,
          y: 232,
          angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 -> +45 (+2 CW)
          length: 54,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'I',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
      {
        ...createReflector({
          id: 'secret3-reflector-2',
          x: 424,
          y: 412,
          angle: Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // +60 -> +45 (-3 CCW)
          length: 54,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'II',
        accentColor: DARK_FANTASY_THEME.crystalSapphire,
      },
      {
        ...createReflector({
          id: 'secret3-reflector-3',
          x: 580,
          y: 412,
          angle: -Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // -35 -> -45 (-2 CCW)
          length: 54,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'III',
        accentColor: DARK_FANTASY_THEME.arcaneViolet,
      },
      {
        ...createReflector({
          id: 'secret3-reflector-4',
          x: 580,
          y: 224,
          angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 -> +45 (+3 CW) -> LEFT
          length: 54,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'IV',
        accentColor: DARK_FANTASY_THEME.crystalAmethyst,
      },
    ],
    escapements: [
      createEscapementMechanism({
        id: 'secret3-escapement-1',
        x: 534,
        y: 322,
        armLength: 76,
        hitRadius: 34,
        initialState: 'entry-locked',
        lockAngle: -Math.PI / 2,
        releaseAngle: Math.PI * 0.35,
        label: 'RUNE GATE',
      }),
    ],
    receivers: [
      {
        ...createReceiver({
          id: 'secret3-receiver-1',
          x: 494,
          y: 224,
          radius: 22,
        }),
        label: 'ORACLE',
        kind: 'ancient-door',
      },
    ],
    hazards: [
      {
        ...createMainspringHazard({
          id: 'secret3-hazard-1',
          x: 500,
          y: 462,
          radius: 13,
          axis: 'horizontal',
          speed: 54,
          min: 454,
          max: 546,
          direction: 1,
        }),
        kind: 'void-hazard',
        label: 'ORACLE WARD',
      },
    ],
    obstacles: [
      {
        id: 's3-oracle-obelisk',
        kind: 'stone-monolith',
        x: 468,
        y: 282,
        width: 48,
        height: 76,
        label: 'Oracle Obelisk',
      },
      {
        id: 's3-west-cradle',
        kind: 'stone-monolith',
        x: 334,
        y: 368,
        width: 56,
        height: 16,
        label: 'West Pedestal',
      },
    ],
    decorativeObjects: [
      { id: 's3-rune-obelisk', kind: 'rune-sigil', x: 492, y: 320, radius: 42, speed: 0.14, color: DARK_FANTASY_THEME.arcaneViolet },
      { id: 's3-crystal-ne', kind: 'crystal-cluster', x: 634, y: 262, radius: 18, color: DARK_FANTASY_THEME.arcaneBlue },
    ],
  };
}

function buildChamber4(base) {
  return {
    ...base,
    gravityConfig: {
      ...DEFAULT_GRAVITY_CONFIG,
      enabled: true,
      acceleration: 320,
      maxSpeed: 260,
      damping: 1.4,
      maxSubstepSeconds: 1 / 120,
      restitution: 0,
      solidObstacles: true,
    },
    gravityBody: createGravityBody({
      id: 's4-void-core',
      x: 480,
      y: 318,
      radius: 11,
      gravityScale: 1,
    }),
    sunSource: createSunSource({
      x: 318,
      y: 324,
      direction: { x: 1, y: 0 },
      maxLength: 1600,
      maxReflections: 12,
      intensity: 1,
    }),
    reflectors: [
      {
        ...createReflector({
          id: 'secret4-reflector-1',
          x: 392,
          y: 324,
          angle: -Math.PI / 4 + 4 * DEFAULT_ROTATION_STEP, // -25 -> -45 (-4 CCW)
          length: 52,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'I',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
      {
        ...createReflector({
          id: 'secret4-reflector-2',
          x: 392,
          y: 214,
          angle: -Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // -60 -> -45 (+3 CW)
          length: 52,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'II',
        accentColor: DARK_FANTASY_THEME.crystalSapphire,
      },
      {
        ...createReflector({
          id: 'secret4-reflector-3',
          x: 566,
          y: 214,
          angle: Math.PI / 4 - 4 * DEFAULT_ROTATION_STEP, // +25 -> +45 (+4 CW)
          length: 52,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'III',
        accentColor: DARK_FANTASY_THEME.arcaneViolet,
      },
      {
        ...createReflector({
          id: 'secret4-reflector-4',
          x: 566,
          y: 424,
          angle: -Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // -30 -> -45 (-3 CCW) -> LEFT
          length: 52,
          thickness: 9,
          reflectivity: 0.96,
        }),
        label: 'IV',
        accentColor: DARK_FANTASY_THEME.crystalAmethyst,
      },
    ],
    receivers: [
      {
        ...createReceiver({
          id: 'secret4-receiver-1',
          x: 428,
          y: 424,
          radius: 22,
        }),
        label: 'VOID',
        kind: 'ancient-door',
      },
    ],
    hazards: [
      {
        ...createMainspringHazard({
          id: 'secret4-hazard-1',
          x: 480,
          y: 170,
          radius: 13,
          axis: 'horizontal',
          speed: 62,
          min: 428,
          max: 532,
          direction: 1,
        }),
        kind: 'void-hazard',
        label: 'VOID RIFT N',
      },
      {
        ...createMainspringHazard({
          id: 'secret4-hazard-2',
          x: 496,
          y: 468,
          radius: 13,
          axis: 'horizontal',
          speed: 62,
          min: 444,
          max: 548,
          direction: -1,
        }),
        kind: 'void-hazard',
        label: 'VOID RIFT S',
      },
    ],
    obstacles: [
      {
        id: 's4-void-lintel-top',
        kind: 'stone-monolith',
        x: 438,
        y: 266,
        width: 84,
        height: 18,
        blocksBody: true,
        label: 'Void Lintel',
      },
      {
        id: 's4-void-lintel-bot',
        kind: 'stone-monolith',
        x: 438,
        y: 360,
        width: 84,
        height: 18,
        blocksBody: true,
        label: 'Abyss Plinth',
      },
      {
        id: 's4-east-buttress',
        kind: 'stone-monolith',
        x: 516,
        y: 284,
        width: 18,
        height: 76,
        blocksBody: true,
        label: 'East Buttress',
      },
      {
        id: 's4-sw-pillar',
        kind: 'stone-monolith',
        x: 344,
        y: 374,
        width: 22,
        height: 62,
        blocksBody: true,
        label: 'Void Pillar',
      },
    ],
    decorativeObjects: [
      { id: 's4-rune-core', kind: 'rune-sigil', x: 476, y: 322, radius: 46, speed: -0.18, color: DARK_FANTASY_THEME.arcaneBlue },
      { id: 's4-crystal-nw', kind: 'crystal-cluster', x: 348, y: 230, radius: 18, color: DARK_FANTASY_THEME.crystalAmethyst },
      { id: 's4-crystal-se', kind: 'crystal-cluster', x: 628, y: 382, radius: 18, color: DARK_FANTASY_THEME.arcaneViolet },
    ],
  };
}

function buildChamber5(base) {
  return {
    ...base,
    gravityConfig: {
      ...DEFAULT_GRAVITY_CONFIG,
      enabled: true,
      acceleration: 320,
      maxSpeed: 260,
      damping: 1.4,
      maxSubstepSeconds: 1 / 120,
      restitution: 0,
      solidObstacles: true,
    },
    gravityBody: createGravityBody({
      id: 's5-eternal-core',
      x: 356,
      y: 318,
      radius: 11,
      gravityScale: 1,
    }),
    sunSource: createSunSource({
      x: 318,
      y: 242,
      direction: { x: 1, y: 0 },
      maxLength: 1800,
      maxReflections: 14,
      intensity: 1,
    }),
    reflectors: [
      {
        ...createReflector({
          id: 'secret5-reflector-1',
          x: 392,
          y: 242,
          angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 -> +45 (+2 CW)
          length: 50,
          thickness: 9,
          reflectivity: 0.97,
        }),
        label: 'I',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
      {
        ...createReflector({
          id: 'secret5-reflector-2',
          x: 392,
          y: 424,
          angle: Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // +55 -> +45 (-2 CCW)
          length: 50,
          thickness: 9,
          reflectivity: 0.97,
        }),
        label: 'II',
        accentColor: DARK_FANTASY_THEME.crystalSapphire,
      },
      {
        ...createReflector({
          id: 'secret5-reflector-3',
          x: 572,
          y: 424,
          angle: -Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // -35 -> -45 (-2 CCW)
          length: 50,
          thickness: 9,
          reflectivity: 0.97,
        }),
        label: 'III',
        accentColor: DARK_FANTASY_THEME.arcaneViolet,
      },
      {
        ...createReflector({
          id: 'secret5-reflector-4',
          x: 572,
          y: 220,
          angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 -> +45 (+2 CW) -> LEFT
          length: 50,
          thickness: 9,
          reflectivity: 0.97,
        }),
        label: 'IV',
        accentColor: DARK_FANTASY_THEME.crystalAmethyst,
      },
      {
        ...createReflector({
          id: 'secret5-reflector-5',
          x: 496,
          y: 220,
          angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 -> +45 (+3 CW) -> UP
          length: 50,
          thickness: 9,
          reflectivity: 0.97,
        }),
        label: 'V',
        accentColor: DARK_FANTASY_THEME.arcaneBlue,
      },
    ],
    escapements: [
      createEscapementMechanism({
        id: 'secret5-escapement-1',
        x: 528,
        y: 326,
        armLength: 76,
        hitRadius: 34,
        initialState: 'entry-locked',
        lockAngle: -Math.PI / 2,
        releaseAngle: Math.PI * 0.35,
        label: 'SANCTUM GATE',
      }),
    ],
    receivers: [
      {
        ...createReceiver({
          id: 'secret5-receiver-1',
          x: 496,
          y: 156,
          radius: 22,
        }),
        label: 'ETERNUM',
        kind: 'ancient-door',
      },
    ],
    masterMechanism: createMasterMechanism({
      id: 'secret5-master-seal',
      x: 468,
      y: 318,
      label: 'ETERNAL SEAL',
      requiredReceiverId: 'secret5-receiver-1',
      requiredEscapementIds: ['secret5-escapement-1'],
      requiredGravityDirection: 2,
      minGravityRotations: 2,
      requiredZone: { x: 356, y: 214, radius: 36 },
    }),
    hazards: [
      {
        ...createMainspringHazard({
          id: 'secret5-hazard-1',
          x: 486,
          y: 388,
          radius: 13,
          axis: 'horizontal',
          speed: 58,
          min: 442,
          max: 530,
          direction: 1,
        }),
        kind: 'void-hazard',
        label: 'SANCTUM WRAITH',
      },
      {
        ...createMainspringHazard({
          id: 'secret5-hazard-2',
          x: 464,
          y: 268,
          radius: 12,
          axis: 'horizontal',
          speed: 54,
          min: 432,
          max: 498,
          direction: -1,
        }),
        kind: 'void-hazard',
        label: 'VOID SPARK',
      },
    ],
    obstacles: [
      {
        id: 's5-seal-lintel',
        kind: 'stone-monolith',
        x: 332,
        y: 182,
        width: 56,
        height: 14,
        blocksBody: true,
        label: 'Sanctum Lintel',
      },
      {
        id: 's5-west-guide',
        kind: 'stone-monolith',
        x: 320,
        y: 274,
        width: 14,
        height: 98,
        blocksBody: true,
        label: 'West Runic Wall',
      },
      {
        id: 's5-west-shelf',
        kind: 'stone-monolith',
        x: 330,
        y: 358,
        width: 66,
        height: 16,
        blocksBody: true,
        label: 'Counterweight Pedestal',
      },
      {
        id: 's5-center-pillar',
        kind: 'stone-monolith',
        x: 422,
        y: 298,
        width: 24,
        height: 60,
        blocksBody: true,
        label: 'Runic Pillar',
      },
    ],
    decorativeObjects: [
      { id: 's5-rune-nw', kind: 'rune-sigil', x: 356, y: 214, radius: 28, speed: 0.25, color: DARK_FANTASY_THEME.arcaneBlue },
      { id: 's5-rune-center', kind: 'rune-sigil', x: 468, y: 318, radius: 44, speed: -0.15, color: DARK_FANTASY_THEME.arcaneViolet },
      { id: 's5-crystal-se', kind: 'crystal-cluster', x: 626, y: 364, radius: 20, color: DARK_FANTASY_THEME.crystalAmethyst },
    ],
  };
}

const CHAMBER_BUILDERS = new Map([
  [1, buildChamber1],
  [2, buildChamber2],
  [3, buildChamber3],
  [4, buildChamber4],
  [5, buildChamber5],
]);

function buildSecretChamberConfig(spec) {
  const base = createBaseChamberLayout(spec);
  const builder = CHAMBER_BUILDERS.get(spec.id);
  return builder ? builder(base) : { ...base, reflectors: [], receivers: [], obstacles: [], decorativeObjects: [] };
}

/**
 * Returns a fresh playable configuration for the requested Secret Chamber (1–5).
 * Rejects invalid chamber IDs with a RangeError without altering internal registry state.
 *
 * @param {number} chamberId
 */
export function getSecretChamberConfig(chamberId) {
  assertValidSecretChamberId(chamberId);
  return buildSecretChamberConfig(SPEC_BY_ID.get(chamberId));
}

/**
 * Returns fresh configuration objects for all five Secret Chambers in sequence.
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
    theme: 'dark-fantasy',
    difficulty: spec.difficulty,
    objective: spec.objective,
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
