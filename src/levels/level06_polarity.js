import { PALETTE } from '@/core/constants.js';

/**
 * Chamber VI — "VI. The Inverted Escapement"
 * Advanced synthesis chamber combining:
 *  - Gravity platforming + automatic polarity inversion pad
 *  - Pushable brass counterweight & pressure plate gate
 *  - Sapphire optical filter recoloring the sunbeam
 *  - Mechanically coupled dual-mirror linkage (rotating mirror-vi-a turns mirror-vi-b in lockstep)
 *
 * Optical solution:
 *   Rotate mirror-vi-a to Math.PI / 4 (coupled mirror-vi-b automatically aligns to Math.PI / 4!)
 */
export const level06Polarity = {
  id: 'level-06-polarity',
  title: 'VI. The Inverted Escapement',
  subtitle: 'Polarity & Linkage',
  hint: 'Step on the polarity rune or press G to flip gravity · Weight the plate to open the shutter · Rotate the linked mirror!',
  spawn: { x: 130, y: 635 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  environment: {
    plaqueTitle: 'CHAMBER VI · INVERTED ESCAPEMENT',
    spawnPad: { x: 130, y: 635, radius: 38, label: 'START' },
    conduits: [
      {
        drivenBy: 'receiver-sapphire',
        points: [
          { x: 1130, y: 520 },
          { x: 1130, y: 424 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-6',
      x: 120,
      y: 200,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  filters: [
    {
      id: 'filter-sapphire',
      x: 340,
      y: 200,
      length: 92,
      angle: Math.PI / 2,
      color: PALETTE.sapphireBeam,
      transmittance: 0.96,
    },
  ],
  mirrors: [
    {
      id: 'mirror-vi-a',
      x: 960,
      y: 200,
      length: 108,
      angle: -0.22,
      rotatable: true,
      coupledTo: 'mirror-vi-b',
      couplingRatio: 1,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-vi-b',
      x: 960,
      y: 520,
      length: 108,
      angle: -0.22,
      rotatable: false,
      coupledFollower: true,
    },
  ],
  walls: [
    {
      id: 'vi-ledge-left',
      p1: { x: 80, y: 575 },
      p2: { x: 340, y: 575 },
      thickness: 22,
    },
    {
      id: 'vi-bridge-center',
      p1: { x: 420, y: 480 },
      p2: { x: 760, y: 480 },
      thickness: 22,
    },
    {
      id: 'vi-ceiling-shelf',
      p1: { x: 760, y: 120 },
      p2: { x: 1140, y: 120 },
      thickness: 20,
    },
  ],
  gravityPads: [
    {
      id: 'pad-flip-1',
      x: 290,
      y: 545,
      radius: 26,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-vi',
      x: 640,
      y: 467,
      width: 78,
    },
  ],
  weights: [
    {
      id: 'weight-vi',
      x: 520,
      y: 448,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-vi',
      p1: { x: 730, y: 145 },
      p2: { x: 730, y: 260 },
      drivenBy: 'plate-vi',
      speed: 2.8,
    },
  ],
  receivers: [
    {
      id: 'receiver-sapphire',
      x: 1130,
      y: 520,
      radius: 32,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-vi-main',
    },
  ],
  gears: [
    {
      id: 'gear-vi-main',
      x: 1130,
      y: 520,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-vi-sub',
      x: 1130,
      y: 424,
      teeth: 10,
      radius: 40,
      angle: 0.25,
      role: 'driven',
    },
  ],
};
