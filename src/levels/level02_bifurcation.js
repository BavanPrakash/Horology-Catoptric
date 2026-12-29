import { PALETTE } from '@/core/constants.js';

/**
 * Puzzle II — "II. The Twin Escapements"
 * Introduces a rotatable crystal beam splitter and a fixed antique brass reflector.
 *
 * Solution angles:
 *   splitter-1:   -Math.PI / 4  (splits beam: right to fixed reflector, up to mirror-upper)
 *   mirror-upper: -Math.PI / 4  (steers upper beam right into receiver-north)
 *   mirror-lower:  Math.PI / 4  (steers reflected downward beam right into receiver-south)
 */
export const level02Bifurcation = {
  id: 'level-02-bifurcation',
  title: 'II. The Twin Escapements',
  subtitle: 'Beam Bifurcation',
  hint: 'Split the golden sunbeam across the crystal prism to awaken both solar dials simultaneously.',
  spawn: { x: 215, y: 520 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  emitters: [
    {
      id: 'sun-emitter-2',
      x: 120,
      y: 360,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-1',
      x: 390,
      y: 360,
      length: 108,
      angle: -0.2,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: -Math.PI / 4,
    },
  ],
  mirrors: [
    {
      id: 'mirror-upper',
      x: 390,
      y: 170,
      length: 108,
      angle: -1.1,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'reflector-lower',
      x: 760,
      y: 360,
      length: 108,
      angle: Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'mirror-lower',
      x: 760,
      y: 535,
      length: 108,
      angle: 0.22,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
  ],
  walls: [
    {
      id: 'pillar-mid',
      p1: { x: 600, y: 225 },
      p2: { x: 600, y: 305 },
    },
    {
      id: 'pillar-east',
      p1: { x: 870, y: 255 },
      p2: { x: 870, y: 455 },
    },
  ],
  receivers: [
    {
      id: 'receiver-north',
      x: 980,
      y: 170,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-north-main',
    },
    {
      id: 'receiver-south',
      x: 980,
      y: 535,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-south-main',
    },
  ],
  gears: [
    {
      id: 'gear-north-main',
      x: 980,
      y: 170,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-north-sub',
      x: 1076,
      y: 170,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-south-main',
      x: 980,
      y: 535,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-south-sub',
      x: 1076,
      y: 535,
      teeth: 10,
      radius: 40,
      angle: 0.35,
      role: 'driven',
    },
  ],
};
