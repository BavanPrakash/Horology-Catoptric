import { PALETTE } from '@/core/constants.js';

/**
 * Chamber XV — "XV. The Perpetual Heart" (Campaign Finale)
 *
 * The true inner sanctum of Horology Catoptric combining:
 *  - Cyclical Gravity Clock (4-way cardinal shifts locked by the ruby dial!)
 *  - Slipping mainspring coil stabilized by the ruby dial
 *  - Light-blocking sweeping mainspring blade + lower escapement piston hazard
 *  - Rising brass counterweight + ceiling pressure plate shutter gate
 *  - Gravity-responsive plumb-bob mirror + golden → sapphire optical relay turret
 *  - Coupled dual-mirror pair + fixed brass reflector
 *  - Grand 4-gear Perpetual Heart escapement train
 *
 * Optical solution angles:
 *   splitter-xv:    Math.PI / 4
 *   mirror-xv-ruby: Math.PI / 4
 *   mirror-xv-a:   -Math.PI / 4 (coupled mirror-xv-b follows to -Math.PI / 4!)
 */
export const level15PerpetualHeart = {
  id: 'level-15-perpetual-heart',
  title: 'XV. The Perpetual Heart',
  subtitle: 'Campaign Finale',
  hint: 'Lock the 4-way Gravity Clock with ruby light, lift the weight to retract the shutter, and awaken the Perpetual Heart!',
  spawn: { x: 130, y: 625 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  gravityClock: {
    mode: 'cyclical',
    interval: 5.0,
    magnitude: 980,
    lockedBy: 'receiver-xv-ruby',
    lockThreshold: 0.45,
  },
  mainspring: {
    initialTension: 0.25,
    windRate: 0.13,
    unwindRate: 0.38,
    slipDuration: 1.5,
    speedBoost: 1.65,
    stabilizedBy: 'receiver-xv-ruby',
  },
  objectives: [
    {
      id: 'xv-lock',
      type: 'charge_receiver',
      targetId: 'receiver-xv-ruby',
      label: 'Energize the ruby dial to lock the 4-way Gravity Clock & brake the blade',
    },
    {
      id: 'xv-gate',
      type: 'open_gate',
      targetId: 'gate-xv',
      label: 'Invert gravity upward to drop the counterweight onto the ceiling plate',
    },
    {
      id: 'xv-relay',
      type: 'hit_element',
      targetId: 'relay-xv-heart',
      label: 'Bounce golden light off the plumb-bob mirror into the heart relay',
    },
    {
      id: 'xv-heart',
      type: 'charge_receiver',
      targetId: 'receiver-xv-heart',
      label: 'Awaken the Perpetual Heart & complete the campaign',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER XV · THE PERPETUAL HEART',
    spawnPad: { x: 130, y: 625, radius: 42, label: 'HEART' },
    plates: [
      { x: 215, y: 145, width: 265, height: 375, label: 'RUBY SANCTUM' },
      { x: 910, y: 145, width: 265, height: 345, label: 'PERPETUAL HEART' },
    ],
    conduits: [
      {
        drivenBy: 'receiver-xv-ruby',
        points: [
          { x: 555, y: 455 },
          { x: 650, y: 455 },
          { x: 650, y: 300 },
        ],
      },
      {
        drivenBy: 'receiver-xv-heart',
        points: [
          { x: 1115, y: 415 },
          { x: 1115, y: 223 },
          { x: 1019, y: 223 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-15',
      x: 110,
      y: 210,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-xv',
      x: 285,
      y: 210,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  filters: [
    {
      id: 'filter-xv-ruby',
      x: 285,
      y: 330,
      length: 84,
      angle: 0,
      color: PALETTE.rubyBeam,
      transmittance: 0.98,
    },
  ],
  mirrors: [
    {
      id: 'mirror-xv-ruby',
      x: 285,
      y: 455,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-xv-plumb',
      x: 830,
      y: 210,
      length: 108,
      angle: -0.15,
      gravityMirror: true,
      normalAngle: -0.15,
      invertedAngle: Math.PI / 4,
      pivotSpeed: 6,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'mirror-xv-a',
      x: 975,
      y: 415,
      length: 108,
      angle: -0.22,
      rotatable: true,
      coupledTo: 'mirror-xv-b',
      couplingRatio: 1,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-xv-b',
      x: 975,
      y: 210,
      length: 108,
      angle: -0.22,
      rotatable: false,
      coupledFollower: true,
    },
    {
      id: 'reflector-xv-east',
      x: 1115,
      y: 210,
      length: 108,
      angle: Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
  ],
  relays: [
    {
      id: 'relay-xv-heart',
      x: 830,
      y: 415,
      radius: 22,
      requiredColor: PALETTE.sunbeamGold,
      outputColor: PALETTE.sapphireBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
  ],
  walls: [
    {
      id: 'xv-shelf-floor',
      p1: { x: 430, y: 560 },
      p2: { x: 660, y: 560 },
      thickness: 22,
    },
    {
      id: 'xv-shelf-ceiling',
      p1: { x: 430, y: 120 },
      p2: { x: 660, y: 120 },
      thickness: 22,
    },
  ],
  gravityPads: [
    {
      id: 'pad-xv-flip',
      x: 230,
      y: 620,
      radius: 26,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-xv-ceiling',
      x: 545,
      y: 138,
      width: 82,
    },
  ],
  weights: [
    {
      id: 'weight-xv',
      x: 545,
      y: 520,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-xv',
      p1: { x: 435, y: 155 },
      p2: { x: 435, y: 275 },
      drivenBy: 'plate-xv-ceiling',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-xv-sweeper',
      type: 'sweeper',
      x: 650,
      y: 300,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.1,
      phaseOffset: 0.25,
      blocksLight: true,
      brakedBy: 'receiver-xv-ruby',
      brakeThreshold: 0.45,
    },
    {
      id: 'hazard-xv-piston',
      type: 'piston',
      p1: { x: 770, y: 650 },
      p2: { x: 770, y: 515 },
      radius: 18,
      period: 3.1,
      phaseOffset: 0.45,
    },
  ],
  receivers: [
    {
      id: 'receiver-xv-ruby',
      x: 555,
      y: 455,
      radius: 28,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-xv-ruby',
    },
    {
      id: 'receiver-xv-heart',
      x: 1115,
      y: 415,
      radius: 34,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-xv-1',
    },
  ],
  gears: [
    {
      id: 'gear-xv-ruby',
      x: 555,
      y: 455,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xv-1',
      x: 1115,
      y: 415,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xv-2',
      x: 1115,
      y: 319,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-xv-3',
      x: 1115,
      y: 223,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driven',
    },
    {
      id: 'gear-xv-4',
      x: 1019,
      y: 223,
      teeth: 10,
      radius: 40,
      angle: 0.3,
      role: 'driven',
    },
  ],
};
