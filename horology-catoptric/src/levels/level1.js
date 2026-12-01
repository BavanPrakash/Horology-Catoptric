import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { createSunSource } from '../light.js';
import { createReceiver } from '../receivers.js';
import { createReflector } from '../reflectors.js';

/**
 * Creates a fresh configuration object for Level 1: The First Reflection.
 * Pure data factory kept separate from Canvas rendering logic.
 */
export function createLevel1Config() {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;

  const sunSource = createSunSource({
    x: 332,
    y: 268,
    direction: { x: 1, y: 0 },
    maxLength: 1000,
    maxReflections: 8,
    intensity: 1,
  });

  const reflectors = [
    {
      ...createReflector({
        id: 'level1-reflector-1',
        x: 424,
        y: 268,
        angle: Math.PI / 8,
        length: 64,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'I',
      accentColor: THEME.brightBrass,
    },
    {
      ...createReflector({
        id: 'level1-reflector-2',
        x: 534,
        y: 378,
        angle: -Math.PI / 12,
        length: 64,
        thickness: 9,
        reflectivity: 0.96,
      }),
      label: 'II',
      accentColor: THEME.copperAccent,
    },
  ];

  const receivers = [
    {
      ...createReceiver({
        id: 'level1-receiver-1',
        x: 622,
        y: 318,
        radius: 22,
      }),
      label: 'SOLAR',
    },
  ];

  const obstacles = [
    {
      id: 'l1-bridge-top',
      kind: 'brass-bridge',
      x: 426,
      y: 174,
      width: 108,
      height: 18,
      material: 'antique-brass',
      label: 'Upper Anchor Bridge',
    },
    {
      id: 'l1-plinth-sw',
      kind: 'bronze-plinth',
      x: 332,
      y: 398,
      width: 78,
      height: 20,
      material: 'aged-bronze',
      label: 'Escapement Base',
    },
    {
      id: 'l1-plinth-se',
      kind: 'bronze-plinth',
      x: 564,
      y: 422,
      width: 74,
      height: 18,
      material: 'aged-bronze',
      label: 'Receiver Plinth',
    },
  ];

  const decorativeObjects = [
    {
      id: 'l1-deco-gear-nw',
      kind: 'gear',
      x: 365,
      y: 196,
      radius: 26,
      teeth: 12,
      spokes: 4,
      speed: 0.25,
      phase: 0.2,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      id: 'l1-deco-gear-ne',
      kind: 'gear',
      x: 598,
      y: 208,
      radius: 28,
      teeth: 14,
      spokes: 5,
      speed: -0.22,
      phase: 0.4,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: false,
    },
    {
      id: 'l1-deco-stud-s',
      kind: 'jewel-stud',
      x: 480,
      y: 472,
      radius: 8,
    },
  ];

  return {
    id: 1,
    name: 'The First Reflection',
    difficulty: 'Beginner',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    sunSource,
    reflectors,
    receivers,
    obstacles,
    decorativeObjects,
  };
}
