import { PALETTE } from '@/core/constants.js';

/**
 * Chamber V — "V. The Mainspring Vault"
 * Capstone optical-mechanical chamber introducing moving mainspring hazards:
 *  - An oscillating blued-steel sweeping tension blade guarding the upper gallery
 *  - A linearly compressing escapement piston phased opposite the sweeper
 *
 * Optical solution angles:
 *   mirror-v1:  Math.PI / 4  (reflects rightward sunbeam straight DOWN)
 *   mirror-v2:  Math.PI / 4  (reflects downward beam straight RIGHT across lower chamber)
 *   reflector-v-fixed (fixed): -Math.PI / 4 (reflects rightward beam straight UP)
 *   mirror-v3: -Math.PI / 4  (reflects upward beam straight RIGHT into receiver-vault-v)
 */
export const level05Mainspring = {
  id: 'level-05-mainspring',
  title: 'V. The Mainspring Vault',
  subtitle: 'Tension & Rhythm',
  hint: 'Weave past the oscillating mainspring blades (Shift for precision) and route the beam into the vault dial.',
  spawn: { x: 150, y: 560 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  environment: {
    plaqueTitle: 'CHAMBER V · THE MAINSPRING VAULT',
    spawnPad: { x: 150, y: 560, radius: 44, label: 'SAFE ALCOVE' },
    conduits: [
      {
        drivenBy: 'receiver-vault-v',
        points: [
          { x: 1080, y: 210 },
          { x: 1080, y: 306 },
          { x: 1170, y: 306 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-5',
      x: 120,
      y: 210,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  mirrors: [
    {
      id: 'mirror-v1',
      x: 360,
      y: 210,
      length: 108,
      angle: -0.22,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-v2',
      x: 360,
      y: 520,
      length: 108,
      angle: 1.18,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'reflector-v-fixed',
      x: 880,
      y: 520,
      length: 108,
      angle: -Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'mirror-v3',
      x: 880,
      y: 210,
      length: 108,
      angle: -1.12,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
  ],
  hazards: [
    {
      id: 'hazard-sweeper-1',
      type: 'sweeper',
      x: 620,
      y: 355,
      length: 122,
      bladeWidth: 12,
      startAngle: -Math.PI * 0.82,
      endAngle: -Math.PI * 0.18,
      period: 3.6,
      phaseOffset: 0,
    },
    {
      id: 'hazard-piston-1',
      type: 'piston',
      p1: { x: 620, y: 645 },
      p2: { x: 620, y: 475 },
      radius: 18,
      period: 3.2,
      phaseOffset: 0.5,
    },
  ],
  walls: [
    {
      id: 'vault-brace-north',
      p1: { x: 520, y: 125 },
      p2: { x: 720, y: 125 },
      thickness: 20,
    },
  ],
  receivers: [
    {
      id: 'receiver-vault-v',
      x: 1080,
      y: 210,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-v-main',
    },
  ],
  gears: [
    {
      id: 'gear-v-main',
      x: 1080,
      y: 210,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-v-sub',
      x: 1080,
      y: 306,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
  ],
};
