import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { DEFAULT_GRAVITY_CONFIG, createGravityBody } from '../gravity.js';
import { createMainspringHazard } from '../hazards/mainspring.js';
import { createSunSource } from '../light.js';
import { createReceiver } from '../receivers.js';
import { DEFAULT_ROTATION_STEP, createReflector } from '../reflectors.js';

/**
 * Creates a fresh configuration object for Level 4: The Gravity Clock.
 * Combines a 4-reflector optical loop around an inner clockwork frame,
 * four-direction configurable gravity mechanics, solid movement obstacles,
 * and flanking moving mainspring hazards.
 */
export function createLevel4Config() {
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
    id: 'l4-gravity-core',
    x: 480,
    y: 290,
    radius: 12,
    gravityScale: 1,
  });

  const sunSource = createSunSource({
    x: 320,
    y: 236,
    direction: { x: 1, y: 0 },
    maxLength: 1600,
    maxReflections: 12,
    intensity: 1,
  });

  const reflectors = [
    {
      ...createReflector({
        id: 'level4-reflector-1',
        x: 404,
        y: 236,
        angle: Math.PI / 4 - 4 * DEFAULT_ROTATION_STEP, // +25 deg -> +45 deg (+4 CW)
        length: 52,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'I',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level4-reflector-2',
        x: 404,
        y: 424,
        angle: Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // +60 deg -> +45 deg (-3 CCW)
        length: 52,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'II',
      accentColor: THEME.copperAccent,
    },
    {
      ...createReflector({
        id: 'level4-reflector-3',
        x: 556,
        y: 424,
        angle: -Math.PI / 4 + 3 * DEFAULT_ROTATION_STEP, // -30 deg -> -45 deg (-3 CCW)
        length: 52,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'III',
      accentColor: THEME.antiqueBrass,
    },
    {
      ...createReflector({
        id: 'level4-reflector-4',
        x: 556,
        y: 224,
        angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 deg -> +45 deg (+3 CW)
        length: 52,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'IV',
      accentColor: THEME.brightBrass,
    },
  ];

  const receivers = [
    {
      ...createReceiver({
        id: 'level4-receiver-1',
        x: 456,
        y: 224,
        radius: 15,
      }),
      label: 'SOLAR',
    },
  ];

  const obstacles = [
    {
      id: 'l4-shelf-south',
      kind: 'bronze-plinth',
      x: 432,
      y: 368,
      width: 96,
      height: 16,
      material: 'aged-bronze',
      blocksBody: true,
      label: 'Clockwork South Shelf',
    },
    {
      id: 'l4-wall-west',
      kind: 'brass-bridge',
      x: 422,
      y: 274,
      width: 16,
      height: 94,
      material: 'antique-brass',
      blocksBody: true,
      label: 'West Escapement Pillar',
    },
    {
      id: 'l4-bridge-north',
      kind: 'brass-bridge',
      x: 438,
      y: 262,
      width: 84,
      height: 16,
      material: 'antique-brass',
      blocksBody: true,
      label: 'Crown Balance Bridge',
    },
    {
      id: 'l4-bumper-east',
      kind: 'bronze-plinth',
      x: 522,
      y: 278,
      width: 16,
      height: 90,
      material: 'aged-bronze',
      blocksBody: true,
      label: 'East Pendulum Stop',
    },
  ];

  const hazards = [
    createMainspringHazard({
      id: 'l4-mainspring-east',
      x: 616,
      y: 320,
      radius: 15,
      axis: 'vertical',
      speed: 62,
      min: 256,
      max: 384,
      direction: -1,
      coils: 4,
    }),
    createMainspringHazard({
      id: 'l4-mainspring-west',
      x: 344,
      y: 342,
      radius: 15,
      axis: 'vertical',
      speed: 54,
      min: 278,
      max: 396,
      direction: 1,
      coils: 4,
    }),
  ];

  const decorativeObjects = [
    {
      id: 'l4-deco-gear-nw',
      kind: 'gear',
      x: 358,
      y: 196,
      radius: 21,
      teeth: 12,
      spokes: 4,
      speed: 0.32,
      phase: 0.2,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      id: 'l4-deco-gear-se',
      kind: 'gear',
      x: 618,
      y: 438,
      radius: 22,
      teeth: 14,
      spokes: 5,
      speed: -0.28,
      phase: 0.4,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: true,
    },
    {
      id: 'l4-deco-stud-s',
      kind: 'jewel-stud',
      x: 480,
      y: 486,
      radius: 7,
    },
  ];

  return {
    id: 4,
    name: 'The Gravity Clock',
    difficulty: 'Expert',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    gravityConfig,
    gravityBody,
    sunSource,
    reflectors,
    receivers,
    obstacles,
    hazards,
    decorativeObjects,
  };
}
