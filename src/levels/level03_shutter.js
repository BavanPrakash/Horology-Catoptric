import { PALETTE } from '@/core/constants.js';

/**
 * Puzzle III — "III. The Golden Shutter"
 * Introduces a sliding mechanical brass shutter gate unlocked by an optical solar latch.
 *
 * Solution angles:
 *   splitter-gate: Math.PI / 4  (splits beam: right toward shutter gate, down to mirror-key)
 *   mirror-key:    Math.PI / 4  (routes lower beam into receiver-latch, opening gate-1)
 *   mirror-final: -Math.PI / 4  (routes upper beam from fixed reflector-east left into receiver-vault)
 */
export const level03Shutter = {
  id: 'level-03-shutter',
  title: 'III. The Golden Shutter',
  subtitle: 'Optical Interlock',
  hint: 'Energize the lower latch dial to retract the brass shutter, then reflect the sunbeam into the vault dial.',
  spawn: { x: 215, y: 415 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  emitters: [
    {
      id: 'sun-emitter-3',
      x: 120,
      y: 220,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-gate',
      x: 350,
      y: 220,
      length: 108,
      angle: 0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  mirrors: [
    {
      id: 'mirror-key',
      x: 350,
      y: 500,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'reflector-east',
      x: 960,
      y: 220,
      length: 108,
      angle: Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'mirror-final',
      x: 960,
      y: 500,
      length: 108,
      angle: -1.25,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
  ],
  walls: [
    {
      id: 'vault-divider',
      p1: { x: 670, y: 385 },
      p2: { x: 670, y: 610 },
    },
  ],
  gates: [
    {
      id: 'gate-1',
      p1: { x: 690, y: 160 },
      p2: { x: 690, y: 280 },
      drivenBy: 'receiver-latch',
      threshold: 0.65,
      speed: 2.5,
    },
  ],
  receivers: [
    {
      id: 'receiver-latch',
      x: 570,
      y: 500,
      radius: 30,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.5,
      dischargeTime: 0.4,
      drivesGearId: 'gear-latch',
    },
    {
      id: 'receiver-vault',
      x: 770,
      y: 500,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.55,
      dischargeTime: 0.4,
      drivesGearId: 'gear-vault',
    },
  ],
  gears: [
    {
      id: 'gear-latch',
      x: 570,
      y: 500,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-vault',
      x: 770,
      y: 500,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-vault-sub',
      x: 770,
      y: 596,
      teeth: 10,
      radius: 40,
      angle: 0.15,
      role: 'driven',
    },
  ],
};
