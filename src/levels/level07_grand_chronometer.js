import { PALETTE } from '@/core/constants.js';

/**
 * Chamber VII — "VII. The Grand Catoptric" (Grand Finale)
 * Combines gravity, a rotatable crystal beam splitter, an optical-interrupting
 * moving mainspring hazard braked by a solar latch dial, a lower piston hazard,
 * and interlocking watchmaker gear trains.
 *
 * Optical solution angles:
 *   splitter-grand:     Math.PI / 4 (splits golden beam: right toward vault dial, down to brake mirror)
 *   mirror-grand-brake: Math.PI / 4 (steers lower beam into receiver-brake, locking the sweeping blade!)
 */
export const level07GrandChronometer = {
  id: 'level-07-grand-chronometer',
  title: 'VII. The Grand Catoptric',
  subtitle: 'Master Alignment',
  hint: 'Split the sunbeam to energize the lower brake dial — locking the light-blocking mainspring clears the grand dial!',
  spawn: { x: 130, y: 635 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  environment: {
    plaqueTitle: 'CHAMBER VII · THE GRAND CATOPTRIC',
    spawnPad: { x: 130, y: 635, radius: 40, label: 'FINALE' },
    conduits: [
      {
        drivenBy: 'receiver-brake',
        points: [
          { x: 590, y: 470 },
          { x: 640, y: 470 },
          { x: 640, y: 290 },
        ],
      },
      {
        drivenBy: 'receiver-grand',
        points: [
          { x: 1060, y: 200 },
          { x: 1060, y: 312 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-7',
      x: 120,
      y: 200,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-grand',
      x: 340,
      y: 200,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  mirrors: [
    {
      id: 'mirror-grand-brake',
      x: 340,
      y: 470,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
  ],
  hazards: [
    {
      id: 'hazard-grand-sweeper',
      type: 'sweeper',
      x: 640,
      y: 290,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.4,
      phaseOffset: 0.25,
      blocksLight: true,
      brakedBy: 'receiver-brake',
      brakeThreshold: 0.5,
    },
    {
      id: 'hazard-grand-piston',
      type: 'piston',
      p1: { x: 880, y: 650 },
      p2: { x: 880, y: 515 },
      radius: 18,
      period: 3.1,
      phaseOffset: 0.5,
    },
  ],
  walls: [
    {
      id: 'vii-bridge-mid',
      p1: { x: 400, y: 560 },
      p2: { x: 780, y: 560 },
      thickness: 22,
    },
    {
      id: 'vii-shelf-east',
      p1: { x: 930, y: 455 },
      p2: { x: 1180, y: 455 },
      thickness: 22,
    },
  ],
  receivers: [
    {
      id: 'receiver-brake',
      x: 590,
      y: 470,
      radius: 30,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-brake',
    },
    {
      id: 'receiver-grand',
      x: 1060,
      y: 200,
      radius: 34,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-grand-main',
    },
  ],
  gears: [
    {
      id: 'gear-brake',
      x: 590,
      y: 470,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-grand-main',
      x: 1060,
      y: 200,
      teeth: 16,
      radius: 64,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-grand-sub',
      x: 1060,
      y: 312,
      teeth: 12,
      radius: 48,
      angle: 0.2,
      role: 'driven',
    },
  ],
};
