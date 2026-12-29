import { PALETTE } from '@/core/constants.js';

/**
 * Puzzle IV — "IV. The Pendulum Well"
 * Combines gravity platforming, pushable brass counterweight, floor pressure plate,
 * sliding shutter gate, catoptric mirror alignment, and interlocking gears.
 *
 * Controls highlight:
 *   A / D or Arrows: Move · Space / W / Up: Jump · G: Invert Gravity
 *   Push the brass counterweight onto the glowing floor plate to hold the shutter open!
 *
 * Optical solution angles:
 *   mirror-drop:      Math.PI / 4  (reflects downward emitter beam straight RIGHT)
 *   mirror-top-right: Math.PI / 4  (reflects rightward beam straight DOWN into receiver-pendulum)
 */
export const level04Pendulum = {
  id: 'level-04-pendulum',
  title: 'IV. The Pendulum Well',
  subtitle: 'Gravity & Counterweight',
  hint: 'Move: A/D · Jump: Space/W · Flip Gravity: G · Hold the brass plate with the counterweight to retract the shutter!',
  spawn: { x: 140, y: 635 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  emitters: [
    {
      id: 'sun-emitter-4',
      x: 200,
      y: 95,
      angle: Math.PI / 2,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  mirrors: [
    {
      id: 'mirror-drop',
      x: 200,
      y: 210,
      length: 108,
      angle: 0.25,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-top-right',
      x: 980,
      y: 210,
      length: 108,
      angle: -0.22,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
  ],
  walls: [
    {
      id: 'ledge-left',
      p1: { x: 90, y: 585 },
      p2: { x: 380, y: 585 },
      thickness: 22,
    },
    {
      id: 'ledge-center',
      p1: { x: 450, y: 490 },
      p2: { x: 760, y: 490 },
      thickness: 22,
    },
    {
      id: 'ledge-right',
      p1: { x: 820, y: 405 },
      p2: { x: 1140, y: 405 },
      thickness: 22,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-shutter',
      x: 610,
      y: 477,
      width: 78,
    },
  ],
  weights: [
    {
      id: 'weight-1',
      x: 520,
      y: 458,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-pendulum',
      p1: { x: 740, y: 150 },
      p2: { x: 740, y: 270 },
      drivenBy: 'plate-shutter',
      speed: 2.8,
    },
  ],
  receivers: [
    {
      id: 'receiver-pendulum',
      x: 980,
      y: 345,
      radius: 30,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.55,
      dischargeTime: 0.45,
      drivesGearId: 'gear-pend-main',
    },
  ],
  gears: [
    {
      id: 'gear-pend-main',
      x: 980,
      y: 345,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-pend-sub',
      x: 1076,
      y: 345,
      teeth: 10,
      radius: 40,
      angle: 0.15,
      role: 'driven',
    },
  ],
};
