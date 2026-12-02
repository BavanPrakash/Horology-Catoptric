import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { createMainspringHazard } from '../hazards/mainspring.js';
import { createSunSource } from '../light.js';
import { createEscapementMechanism } from '../mechanisms/escapement.js';
import { createReceiver } from '../receivers.js';
import { DEFAULT_ROTATION_STEP, createReflector } from '../reflectors.js';

/**
 * Creates a fresh configuration object for Level 3: The Broken Escapement.
 * Features a 4-reflector optical chain gated by a pivoted two-state
 * escapement-pallet mechanism, plus gravity counterweight & flanking hazard.
 */
export function createLevel3Config() {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;

  const sunSource = createSunSource({
    x: 325,
    y: 244,
    direction: { x: 1, y: 0 },
    maxLength: 1600,
    maxReflections: 12,
    intensity: 1,
  });

  const reflectors = [
    {
      ...createReflector({
        id: 'level3-reflector-1',
        x: 420,
        y: 244,
        angle: Math.PI / 4 - 2 * DEFAULT_ROTATION_STEP, // +35 deg -> +45 deg (+2 steps)
        length: 56,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'I',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level3-reflector-2',
        x: 420,
        y: 396,
        angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 deg -> +45 deg (+3 steps)
        length: 56,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'II',
      accentColor: THEME.copperAccent,
    },
    {
      ...createReflector({
        id: 'level3-reflector-3',
        x: 576,
        y: 396,
        angle: -Math.PI / 4 + 2 * DEFAULT_ROTATION_STEP, // -35 deg -> -45 deg (-2 steps)
        length: 56,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'III',
      accentColor: THEME.antiqueBrass,
    },
    {
      ...createReflector({
        id: 'level3-reflector-4',
        x: 576,
        y: 212,
        angle: Math.PI / 4 - 3 * DEFAULT_ROTATION_STEP, // +30 deg -> +45 deg (+3 steps)
        length: 56,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'IV',
      accentColor: THEME.brightBrass,
    },
  ];

  const escapements = [
    createEscapementMechanism({
      id: 'level3-escapement-1',
      x: 495,
      y: 342,
      armLength: 78,
      hitRadius: 34,
      initialState: 'entry-locked',
      lockAngle: 0,
      releaseAngle: -Math.PI * 0.68,
      label: 'PALLET',
    }),
  ];

  const receivers = [
    {
      ...createReceiver({
        id: 'level3-receiver-1',
        x: 482,
        y: 212,
        radius: 20,
      }),
      label: 'SOLAR',
    },
  ];

  const obstacles = [
    {
      id: 'l3-bridge-top',
      kind: 'brass-bridge',
      x: 432,
      y: 164,
      width: 96,
      height: 16,
      material: 'antique-brass',
      label: 'Escapement Cock',
    },
    {
      id: 'l3-plinth-west',
      kind: 'bronze-plinth',
      x: 326,
      y: 356,
      width: 56,
      height: 18,
      material: 'aged-bronze',
      label: 'Pallet Anchor Seat',
    },
    {
      id: 'l3-anchor-south',
      kind: 'bronze-plinth',
      x: 452,
      y: 454,
      width: 96,
      height: 18,
      material: 'aged-bronze',
      label: 'Fourth Wheel Plate',
    },
  ];

  const hazards = [
    createMainspringHazard({
      id: 'l3-mainspring-w',
      x: 375,
      y: 424,
      radius: 15,
      axis: 'horizontal',
      speed: 58,
      min: 345,
      max: 405,
      direction: 1,
      coils: 4,
    }),
  ];

  const gravityBody = {
    id: 'l3-counterweight',
    x: 365,
    y: 318,
    vx: 0,
    vy: 0,
    radius: 11,
    gravityScale: 1,
  };

  const decorativeObjects = [
    {
      id: 'l3-deco-gear-nw',
      kind: 'gear',
      x: 356,
      y: 196,
      radius: 21,
      teeth: 12,
      spokes: 4,
      speed: 0.3,
      phase: 0.15,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      id: 'l3-deco-gear-se',
      kind: 'gear',
      x: 622,
      y: 438,
      radius: 22,
      teeth: 14,
      spokes: 5,
      speed: -0.26,
      phase: 0.35,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: true,
    },
    {
      id: 'l3-deco-stud-s',
      kind: 'jewel-stud',
      x: 495,
      y: 486,
      radius: 7,
    },
  ];

  return {
    id: 3,
    name: 'The Broken Escapement',
    difficulty: 'Advanced',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    sunSource,
    reflectors,
    escapements,
    receivers,
    obstacles,
    hazards,
    gravityBody,
    decorativeObjects,
  };
}
