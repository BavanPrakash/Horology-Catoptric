import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { DEFAULT_GRAVITY_CONFIG, createGravityBody } from '../gravity.js';
import { createMainspringHazard } from '../hazards/mainspring.js';
import { createSunSource } from '../light.js';
import { createEscapementMechanism } from '../mechanisms/escapement.js';
import { createMasterMechanism } from '../mechanisms/master-mechanism.js';
import { createReceiver } from '../receivers.js';
import { DEFAULT_ROTATION_STEP, createReflector } from '../reflectors.js';

/**
 * Creates the Phase 16 foundation configuration for Level 5:
 * "The Horological Masterpiece".
 * Combines 5 reflectors, a solar receiver, an escapement-pallet gate,
 * 4-direction advanced gravity, solid obstacles, 2 moving mainspring hazards,
 * and the multi-condition Master Chronometer mechanism.
 */
export function createLevel5Config() {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;

  const gravityConfig = {
    ...DEFAULT_GRAVITY_CONFIG,
    enabled: true,
    acceleration: 320,
    maxSpeed: 260,
    damping: 1.4,
    maxSubstepSeconds: 1 / 120,
    restitution: 0,
    solidObstacles: true,
  };

  const gravityBody = createGravityBody({
    id: 'l5-master-counterweight',
    x: 356,
    y: 316,
    radius: 11,
    gravityScale: 1,
  });

  const sunSource = createSunSource({
    x: 318,
    y: 242,
    direction: { x: 1, y: 0 },
    maxLength: 1800,
    maxReflections: 14,
    intensity: 1,
  });

  const reflectors = [
    {
      ...createReflector({
        id: 'level5-reflector-1',
        x: 392,
        y: 242,
        angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 deg -> +45 deg (+2 CW)
        length: 50,
        thickness: 9,
        reflectivity: 0.97,
      }),
      label: 'I',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level5-reflector-2',
        x: 392,
        y: 424,
        angle: Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // +55 deg -> +45 deg (-2 CCW)
        length: 50,
        thickness: 9,
        reflectivity: 0.97,
      }),
      label: 'II',
      accentColor: THEME.copperAccent,
    },
    {
      ...createReflector({
        id: 'level5-reflector-3',
        x: 572,
        y: 424,
        angle: -Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // -35 deg -> -45 deg (-2 CCW)
        length: 50,
        thickness: 9,
        reflectivity: 0.97,
      }),
      label: 'III',
      accentColor: THEME.antiqueBrass,
    },
    {
      ...createReflector({
        id: 'level5-reflector-4',
        x: 572,
        y: 220,
        angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 deg -> +45 deg (+2 CW)
        length: 50,
        thickness: 9,
        reflectivity: 0.97,
      }),
      label: 'IV',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level5-reflector-5',
        x: 480,
        y: 220,
        angle: -Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // -30 deg -> -45 deg (-3 CCW)
        length: 48,
        thickness: 9,
        reflectivity: 0.97,
      }),
      label: 'V',
      accentColor: THEME.copperAccent,
    },
  ];

  const escapements = [
    createEscapementMechanism({
      id: 'level5-escapement-1',
      x: 482,
      y: 368,
      armLength: 74,
      hitRadius: 34,
      initialState: 'entry-locked',
      lockAngle: 0,
      releaseAngle: -Math.PI * 0.65,
      label: 'PALLET',
    }),
  ];

  const receivers = [
    {
      ...createReceiver({
        id: 'level5-receiver-1',
        x: 480,
        y: 288,
        radius: 17,
      }),
      label: 'SOLAR',
    },
  ];

  const obstacles = [
    {
      id: 'l5-shelf-sw',
      kind: 'bronze-plinth',
      x: 330,
      y: 360,
      width: 52,
      height: 14,
      material: 'aged-bronze',
      blocksBody: true,
      label: 'Counterweight Pedestal',
    },
    {
      id: 'l5-wall-sw',
      kind: 'brass-bridge',
      x: 320,
      y: 278,
      width: 14,
      height: 96,
      material: 'antique-brass',
      blocksBody: true,
      label: 'West Balance Guide',
    },
    {
      id: 'l5-catch-nw',
      kind: 'brass-bridge',
      x: 328,
      y: 196,
      width: 54,
      height: 14,
      material: 'antique-brass',
      blocksBody: true,
      label: 'Master Seal Catch',
    },
    {
      id: 'l5-bridge-north',
      kind: 'brass-bridge',
      x: 422,
      y: 164,
      width: 116,
      height: 16,
      material: 'antique-brass',
      blocksBody: true,
      label: 'Master Crown Bridge',
    },
    {
      id: 'l5-anchor-south',
      kind: 'bronze-plinth',
      x: 430,
      y: 458,
      width: 100,
      height: 16,
      material: 'aged-bronze',
      blocksBody: true,
      label: 'Tourbillon Base',
    },
  ];

  const hazards = [
    createMainspringHazard({
      id: 'l5-mainspring-east',
      x: 624,
      y: 318,
      radius: 15,
      axis: 'vertical',
      speed: 68,
      min: 252,
      max: 386,
      direction: -1,
      coils: 5,
    }),
    createMainspringHazard({
      id: 'l5-mainspring-south',
      x: 480,
      y: 492,
      radius: 14,
      axis: 'horizontal',
      speed: 64,
      min: 428,
      max: 532,
      direction: 1,
      coils: 4,
    }),
  ];

  const masterMechanism = createMasterMechanism({
    id: 'level5-master-seal',
    x: cx,
    y: 288,
    label: 'MASTER SEAL',
    requiredReceiverId: 'level5-receiver-1',
    requiredEscapementIds: ['level5-escapement-1'],
    requiredGravityDirection: 2, // UP
    minGravityRotations: 2,
    requiredZone: { x: 352, y: 224, radius: 32 },
  });

  const decorativeObjects = [
    {
      id: 'l5-deco-gear-nw',
      kind: 'gear',
      x: 348,
      y: 192,
      radius: 22,
      teeth: 14,
      spokes: 5,
      speed: 0.36,
      phase: 0.2,
      fill: THEME.darkBronze,
      rim: THEME.goldenSunlight,
      jewel: true,
    },
    {
      id: 'l5-deco-gear-ne',
      kind: 'gear',
      x: 616,
      y: 202,
      radius: 21,
      teeth: 12,
      spokes: 4,
      speed: -0.34,
      phase: 0.45,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: true,
    },
    {
      id: 'l5-deco-gear-se',
      kind: 'gear',
      x: 618,
      y: 444,
      radius: 20,
      teeth: 12,
      spokes: 4,
      speed: 0.3,
      phase: 0.1,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
  ];

  return {
    id: 5,
    name: 'The Horological Masterpiece',
    difficulty: 'Final',
    themeAccent: 'master-gold-ruby',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    gravityConfig,
    gravityBody,
    sunSource,
    reflectors,
    escapements,
    receivers,
    obstacles,
    hazards,
    masterMechanism,
    decorativeObjects,
  };
}
