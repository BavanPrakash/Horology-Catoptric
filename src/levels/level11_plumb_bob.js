import { PALETTE } from '@/core/constants.js';

/**
 * Chamber XI — "XI. The Plumb-Bob Pendulum"
 * Introduces gravity-responsive plumb-bob mirrors and ceiling counterweight plates:
 *  - Invert gravity (press G or step onto the polarity rune) to lift the brass
 *    counterweight UP onto the ceiling pressure plate, retracting gate-xi!
 *  - Simultaneously, inverting gravity swings the plumb-bob mirror into 45°,
 *    redirecting the golden sunbeam downward into the vault dial.
 *
 * Optical solution angles:
 *   splitter-xi: Math.PI / 4 (splits golden beam downward & rightward)
 *   Invert gravity UP -> weight hits ceiling plate, gate opens, plumb-bob mirror aligns to PI/4!
 */
export const level11PlumbBob = {
  id: 'level-11-plumb-bob',
  title: 'XI. The Plumb-Bob Pendulum',
  subtitle: 'Gravity Optics',
  hint: 'Align the crystal splitter, then invert gravity (G or rune pad) to drop the weight onto the ceiling plate and swing the plumb-bob mirror!',
  spawn: { x: 130, y: 625 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  environment: {
    plaqueTitle: 'CHAMBER XI · PLUMB-BOB PENDULUM',
    spawnPad: { x: 130, y: 625, radius: 38, label: 'START' },
    conduits: [
      {
        drivenBy: 'receiver-xi-vault',
        points: [
          { x: 960, y: 515 },
          { x: 1056, y: 515 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-11',
      x: 120,
      y: 280,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-xi',
      x: 360,
      y: 280,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  mirrors: [
    {
      id: 'mirror-xi-plumb',
      x: 960,
      y: 280,
      length: 108,
      angle: -0.2,
      gravityMirror: true,
      normalAngle: -0.2,
      invertedAngle: Math.PI / 4,
      pivotSpeed: 6,
      rotatable: false,
      fixed: true,
    },
  ],
  walls: [
    {
      id: 'xi-shelf-floor',
      p1: { x: 480, y: 560 },
      p2: { x: 700, y: 560 },
      thickness: 22,
    },
    {
      id: 'xi-shelf-ceiling',
      p1: { x: 480, y: 120 },
      p2: { x: 700, y: 120 },
      thickness: 22,
    },
  ],
  gravityPads: [
    {
      id: 'pad-xi-flip',
      x: 245,
      y: 620,
      radius: 26,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-xi-ceiling',
      x: 590,
      y: 138,
      width: 82,
    },
  ],
  weights: [
    {
      id: 'weight-xi',
      x: 590,
      y: 520,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-xi',
      p1: { x: 730, y: 220 },
      p2: { x: 730, y: 340 },
      drivenBy: 'plate-xi-ceiling',
      speed: 2.8,
    },
  ],
  receivers: [
    {
      id: 'receiver-xi-floor',
      x: 360,
      y: 515,
      radius: 30,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.55,
      dischargeTime: 0.45,
      drivesGearId: 'gear-xi-1',
    },
    {
      id: 'receiver-xi-vault',
      x: 960,
      y: 515,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-xi-2',
    },
  ],
  gears: [
    {
      id: 'gear-xi-1',
      x: 360,
      y: 515,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xi-2',
      x: 960,
      y: 515,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xi-3',
      x: 1056,
      y: 515,
      teeth: 10,
      radius: 40,
      angle: 0.25,
      role: 'driven',
    },
  ],
};
