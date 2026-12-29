import { PALETTE } from '@/core/constants.js';

/**
 * Chamber VIII — "VIII. The Slipping Mainspring" (Multi-Stage Finale)
 *
 * A 3-stage optical-mechanical gauntlet uniting every system in Horology Catoptric:
 *   Stage I:   Weight the floor anchor plate to retract the upper brass shutter.
 *   Stage II:  Split the beam to energize the lower brake dial, stabilizing the
 *              slipping mainspring and locking the light-blocking sweeping blade.
 *   Stage III: Rotate the coupled dual-mirror linkage to awaken the grand vault.
 *
 * Optical solution angles:
 *   splitter-slip:      Math.PI / 4
 *   mirror-slip-brake:  Math.PI / 4
 *   mirror-slip-a:      Math.PI / 4 (coupled mirror-slip-b follows automatically!)
 */
export const level08SlippingMainspring = {
  id: 'level-08-slipping-mainspring',
  title: 'VIII. The Slipping Mainspring',
  subtitle: 'Three-Stage Finale',
  hint: 'Stage I: Weight the plate · Stage II: Brake the slipping blade with light · Stage III: Align the coupled mirrors!',
  spawn: { x: 130, y: 635 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  mainspring: {
    initialTension: 0.2,
    windRate: 0.14,
    unwindRate: 0.36,
    slipDuration: 1.5,
    speedBoost: 1.65,
    stabilizedBy: 'receiver-slip-brake',
  },
  objectives: [
    {
      id: 'stage-1-gate',
      type: 'open_gate',
      targetId: 'gate-slip-1',
      label: 'Stage I: Weight the anchor plate to retract the shutter',
    },
    {
      id: 'stage-2-brake',
      type: 'charge_receiver',
      targetId: 'receiver-slip-brake',
      label: 'Stage II: Energize the brake dial to calm the slipping blade',
    },
    {
      id: 'stage-3-vault',
      type: 'charge_receiver',
      targetId: 'receiver-slip-core',
      label: 'Stage III: Align the coupled mirrors to awaken the vault',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER VIII · THE SLIPPING MAINSPRING',
    spawnPad: { x: 130, y: 635, radius: 38, label: 'ENTRY' },
    conduits: [
      {
        drivenBy: 'receiver-slip-brake',
        points: [
          { x: 680, y: 445 },
          { x: 770, y: 445 },
          { x: 770, y: 290 },
        ],
      },
      {
        drivenBy: 'receiver-slip-core',
        points: [
          { x: 1135, y: 390 },
          { x: 1135, y: 294 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-8',
      x: 120,
      y: 200,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-slip',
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
      id: 'mirror-slip-brake',
      x: 340,
      y: 445,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-slip-a',
      x: 980,
      y: 200,
      length: 108,
      angle: -0.22,
      rotatable: true,
      coupledTo: 'mirror-slip-b',
      couplingRatio: 1,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-slip-b',
      x: 980,
      y: 390,
      length: 108,
      angle: -0.22,
      rotatable: false,
      coupledFollower: true,
    },
  ],
  walls: [
    {
      id: 'viii-bridge',
      p1: { x: 360, y: 560 },
      p2: { x: 720, y: 560 },
      thickness: 22,
    },
    {
      id: 'viii-shelf-east',
      p1: { x: 860, y: 465 },
      p2: { x: 1180, y: 465 },
      thickness: 22,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-slip-anchor',
      x: 560,
      y: 547,
      width: 82,
    },
  ],
  weights: [
    {
      id: 'weight-slip',
      x: 450,
      y: 528,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-slip-1',
      p1: { x: 610, y: 140 },
      p2: { x: 610, y: 260 },
      drivenBy: 'plate-slip-anchor',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-slip-sweeper',
      type: 'sweeper',
      x: 770,
      y: 290,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.1,
      phaseOffset: 0.2,
      blocksLight: true,
      brakedBy: 'receiver-slip-brake',
      brakeThreshold: 0.5,
    },
  ],
  receivers: [
    {
      id: 'receiver-slip-brake',
      x: 680,
      y: 445,
      radius: 30,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-slip-brake',
    },
    {
      id: 'receiver-slip-core',
      x: 1135,
      y: 390,
      radius: 32,
      requiredColor: PALETTE.sunbeamGold,
      minIntensity: 0.35,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-slip-main',
    },
  ],
  gears: [
    {
      id: 'gear-slip-brake',
      x: 680,
      y: 445,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-slip-main',
      x: 1135,
      y: 390,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-slip-sub',
      x: 1135,
      y: 294,
      teeth: 10,
      radius: 40,
      angle: 0.25,
      role: 'driven',
    },
  ],
};
