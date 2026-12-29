import { PALETTE } from '@/core/constants.js';

/**
 * Chamber X — "X. The Broken Escapement" (Grand 4-Stage Restoration)
 *
 * The fractured heart of the antique pocket watch, uniting every optical and
 * mechanical system in Horology Catoptric:
 *   Stage I:   Weight the anchor plate to retract the upper escapement shutter.
 *   Stage II:  Split the beam through the ruby filter to energize the pivot dial —
 *              calming the slipping mainspring, braking the light-blocking blade,
 *              and swinging the broken brass mirror back into 45° alignment!
 *   Stage III: Guide the upper golden beam off the restored mirror into the core relay.
 *   Stage IV:  Ignite the sapphire escapement heart to awaken the 3-gear crown train.
 *
 * Optical solution angles:
 *   splitter-esc:      Math.PI / 4
 *   mirror-esc-lower:  Math.PI / 4
 *   mirror-esc-broken: automatically pivots to Math.PI / 4 when receiver-esc-pivot charges!
 */
export const level10BrokenEscapement = {
  id: 'level-10-broken-escapement',
  title: 'X. The Broken Escapement',
  subtitle: 'Grand Restoration',
  hint: 'Weight the anchor plate, split light into the ruby dial to mend the broken mirror & brake the blade, then awaken the sapphire heart!',
  spawn: { x: 130, y: 635 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  mainspring: {
    initialTension: 0.25,
    windRate: 0.14,
    unwindRate: 0.36,
    slipDuration: 1.5,
    speedBoost: 1.65,
    stabilizedBy: 'receiver-esc-pivot',
  },
  objectives: [
    {
      id: 'esc-stage-1',
      type: 'open_gate',
      targetId: 'gate-esc-1',
      label: 'Stage I: Weight the anchor plate to retract the shutter',
    },
    {
      id: 'esc-stage-2',
      type: 'charge_receiver',
      targetId: 'receiver-esc-pivot',
      label: 'Stage II: Power the ruby dial to mend the mirror & brake the blade',
    },
    {
      id: 'esc-stage-3',
      type: 'hit_element',
      targetId: 'relay-esc-core',
      label: 'Stage III: Strike the golden relay turret with the restored beam',
    },
    {
      id: 'esc-stage-4',
      type: 'charge_receiver',
      targetId: 'receiver-esc-heart',
      label: 'Stage IV: Awaken the sapphire escapement heart',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER X · THE BROKEN ESCAPEMENT',
    spawnPad: { x: 130, y: 635, radius: 40, label: 'HEART' },
    plates: [
      { x: 220, y: 120, width: 340, height: 140, label: 'FRACTURED BRIDGE' },
      { x: 820, y: 118, width: 360, height: 340, label: 'ESCAPEMENT HEART' },
    ],
    conduits: [
      {
        drivenBy: 'receiver-esc-pivot',
        points: [
          { x: 640, y: 445 },
          { x: 680, y: 445 },
          { x: 680, y: 280 },
        ],
      },
      {
        drivenBy: 'receiver-esc-pivot',
        points: [
          { x: 680, y: 280 },
          { x: 890, y: 280 },
          { x: 890, y: 190 },
        ],
      },
      {
        drivenBy: 'receiver-esc-heart',
        points: [
          { x: 1095, y: 385 },
          { x: 1095, y: 193 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-10',
      x: 110,
      y: 190,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-esc',
      x: 300,
      y: 190,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  filters: [
    {
      id: 'filter-esc-ruby',
      x: 300,
      y: 315,
      length: 84,
      angle: 0,
      color: PALETTE.rubyBeam,
      transmittance: 0.98,
    },
  ],
  mirrors: [
    {
      id: 'mirror-esc-lower',
      x: 300,
      y: 445,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-esc-broken',
      x: 890,
      y: 190,
      length: 108,
      angle: -0.12,
      restAngle: -0.12,
      activeAngle: Math.PI / 4,
      pivotBy: 'receiver-esc-pivot',
      pivotThreshold: 0.45,
      pivotSpeed: 6,
      rotatable: false,
      fixed: true,
    },
  ],
  relays: [
    {
      id: 'relay-esc-core',
      x: 890,
      y: 385,
      radius: 22,
      requiredColor: PALETTE.sunbeamGold,
      outputColor: PALETTE.sapphireBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
  ],
  walls: [
    {
      id: 'x-bridge-anchor',
      p1: { x: 360, y: 560 },
      p2: { x: 700, y: 560 },
      thickness: 22,
    },
    {
      id: 'x-shelf-heart',
      p1: { x: 860, y: 480 },
      p2: { x: 1180, y: 480 },
      thickness: 22,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-esc-anchor',
      x: 575,
      y: 547,
      width: 82,
    },
  ],
  weights: [
    {
      id: 'weight-esc',
      x: 455,
      y: 528,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-esc-1',
      p1: { x: 540, y: 130 },
      p2: { x: 540, y: 250 },
      drivenBy: 'plate-esc-anchor',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-esc-sweeper',
      type: 'sweeper',
      x: 680,
      y: 280,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.1,
      phaseOffset: 0.25,
      blocksLight: true,
      brakedBy: 'receiver-esc-pivot',
      brakeThreshold: 0.45,
    },
  ],
  receivers: [
    {
      id: 'receiver-esc-pivot',
      x: 640,
      y: 445,
      radius: 30,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-esc-latch',
    },
    {
      id: 'receiver-esc-heart',
      x: 1095,
      y: 385,
      radius: 34,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-esc-heart',
    },
  ],
  gears: [
    {
      id: 'gear-esc-latch',
      x: 640,
      y: 445,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-esc-heart',
      x: 1095,
      y: 385,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-esc-mid',
      x: 1095,
      y: 289,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-esc-crown',
      x: 1095,
      y: 193,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driven',
    },
  ],
};
