import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { createMainspringHazard } from '../hazards/mainspring.js';
import { createSunSource } from '../light.js';
import { createReceiver } from '../receivers.js';
import { createReflector } from '../reflectors.js';

/**
 * Creates a fresh configuration object for Level 2: The Slipping Mainspring.
 * Introduces a 3-reflector optical path, moving mainspring hazards, and a
 * gravity-driven counterweight probe inside the pocketwatch chamber.
 */
export function createLevel2Config() {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;

  const sunSource = createSunSource({
    x: 332,
    y: 230,
    direction: { x: 1, y: 0 },
    maxLength: 1100,
    maxReflections: 10,
    intensity: 1,
  });

  const reflectors = [
    {
      ...createReflector({
        id: 'level2-reflector-1',
        x: 468,
        y: 230,
        angle: Math.PI / 6, // 30 deg -> target 45 deg (+3 steps)
        length: 58,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'I',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level2-reflector-2',
        x: 468,
        y: 412,
        angle: Math.PI / 6, // 30 deg -> target +45 deg (+3 steps CW)
        length: 58,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'II',
      accentColor: THEME.copperAccent,
    },
    {
      ...createReflector({
        id: 'level2-reflector-3',
        x: 575,
        y: 412,
        angle: -Math.PI / 6, // -30 deg -> target -45 deg (-3 steps)
        length: 58,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'III',
      accentColor: THEME.antiqueBrass,
    },
  ];

  const receivers = [
    {
      ...createReceiver({
        id: 'level2-receiver-1',
        x: 575,
        y: 240,
        radius: 22,
      }),
      label: 'SOLAR',
    },
  ];

  const obstacles = [
    {
      id: 'l2-bridge-upper',
      kind: 'brass-bridge',
      x: 382,
      y: 174,
      width: 120,
      height: 18,
      material: 'antique-brass',
      label: 'Crown Bridge',
    },
    {
      id: 'l2-pillar-west',
      kind: 'bronze-plinth',
      x: 328,
      y: 364,
      width: 68,
      height: 22,
      material: 'aged-bronze',
      label: 'West Escapement',
    },
    {
      id: 'l2-anchor-south',
      kind: 'bronze-plinth',
      x: 492,
      y: 458,
      width: 88,
      height: 18,
      material: 'aged-bronze',
      label: 'Balance Anchor',
    },
  ];

  const hazards = [
    createMainspringHazard({
      id: 'l2-mainspring-h',
      x: 410,
      y: 318,
      radius: 19,
      axis: 'horizontal',
      speed: 75,
      min: 365,
      max: 540,
      direction: 1,
      coils: 4,
    }),
    createMainspringHazard({
      id: 'l2-mainspring-v',
      x: 626,
      y: 305,
      radius: 18,
      axis: 'vertical',
      speed: 65,
      min: 220,
      max: 390,
      direction: -1,
      coils: 4,
    }),
  ];

  const gravityBody = {
    id: 'l2-counterweight',
    x: 375,
    y: 360,
    vx: 0,
    vy: 0,
    radius: 12,
    gravityScale: 1,
  };

  const decorativeObjects = [
    {
      id: 'l2-deco-gear-nw',
      kind: 'gear',
      x: 358,
      y: 192,
      radius: 22,
      teeth: 12,
      spokes: 4,
      speed: 0.28,
      phase: 0.1,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      id: 'l2-deco-gear-se',
      kind: 'gear',
      x: 616,
      y: 440,
      radius: 24,
      teeth: 14,
      spokes: 5,
      speed: -0.24,
      phase: 0.3,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: true,
    },
    {
      id: 'l2-deco-stud-s',
      kind: 'jewel-stud',
      x: 480,
      y: 486,
      radius: 7,
    },
  ];

  return {
    id: 2,
    name: 'The Slipping Mainspring',
    difficulty: 'Intermediate',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    sunSource,
    reflectors,
    receivers,
    obstacles,
    hazards,
    gravityBody,
    decorativeObjects,
  };
}
