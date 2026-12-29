import { PALETTE } from '@/core/constants.js';

/**
 * Starter Puzzle — "I. The Chronometer Gate"
 *
 * Solution angles:
 *   mirror-1: -Math.PI / 4  (reflects horizontal sunbeam straight UP)
 *   mirror-2: -Math.PI / 4  (reflects upward beam straight RIGHT across the central strut)
 *   mirror-3:  Math.PI / 4  (reflects rightward beam straight DOWN into the solar dial)
 */
export const level01Chronometer = {
  id: 'level-01-chronometer',
  title: 'I. The Chronometer Gate',
  subtitle: 'First Alignment',
  hint: 'Move: WASD / Arrows (Shift for precision) · Rotate nearby mirror: Q / E or drag · Reset: R',
  spawn: { x: 245, y: 520 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  emitters: [
    {
      id: 'sun-emitter',
      x: 130,
      y: 390,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  mirrors: [
    {
      id: 'mirror-1',
      x: 380,
      y: 390,
      length: 108,
      angle: -0.22,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-2',
      x: 380,
      y: 200,
      length: 108,
      angle: -1.15,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-3',
      x: 820,
      y: 200,
      length: 108,
      angle: 0.35,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
  ],
  walls: [
    {
      id: 'escapement-pillar',
      p1: { x: 600, y: 290 },
      p2: { x: 600, y: 545 },
    },
  ],
  receivers: [
    {
      id: 'solar-dial-1',
      x: 820,
      y: 470,
      radius: 34,
      requiredColor: PALETTE.sunbeamGold,
      chargeTime: 0.7,
      dischargeTime: 0.45,
      drivesGearId: 'gear-main',
    },
  ],
  gears: [
    {
      id: 'gear-main',
      x: 820,
      y: 470,
      teeth: 16,
      radius: 64,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-mid',
      x: 932,
      y: 470,
      teeth: 12,
      radius: 48,
      angle: 0.25,
      role: 'driven',
    },
    {
      id: 'gear-escapement',
      x: 932,
      y: 342,
      teeth: 20,
      radius: 80,
      angle: 0.12,
      role: 'driven',
    },
  ],
};
