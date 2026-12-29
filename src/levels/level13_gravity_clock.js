import { PALETTE } from '@/core/constants.js';

/**
 * Chamber XIII — "XIII. The Gravity Clock"
 *
 * The crowning Gravity Clock chamber combining:
 *  - A live ticking Gravity Clock that flips gravity ↓ ↔ ↑ every 4 seconds
 *  - A solar ruby dial that simultaneously LOCKS the Gravity Clock & brakes the
 *    light-blocking sweeping mainspring blade
 *  - A moving lower escapement piston hazard
 *  - A rising brass counterweight triggering a ceiling plate shutter gate
 *  - A gravity-responsive plumb-bob mirror feeding a golden → sapphire relay turret
 *
 * Optical solution angles:
 *   splitter-gc:     Math.PI / 4
 *   mirror-gc-ruby:  Math.PI / 4
 *   Wait for Gravity Clock to flip ↑ (or press G) -> weight opens gate & plumb-bob mirror
 *   aligns into relay-gc-core, illuminating the 3-gear heart!
 */
export const level13GravityClock = {
  id: 'level-13-gravity-clock',
  title: 'XIII. The Gravity Clock',
  subtitle: 'Master Chronometer',
  hint: 'The Gravity Clock flips polarity every 4s! Charge the ruby dial to lock the clock & brake the blade, then route light to the sapphire heart.',
  spawn: { x: 130, y: 625 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  gravityClock: {
    mode: 'oscillating',
    interval: 4.0,
    magnitude: 980,
    lockedBy: 'receiver-gc-lock',
    lockThreshold: 0.5,
  },
  objectives: [
    {
      id: 'gc-lock',
      type: 'charge_receiver',
      targetId: 'receiver-gc-lock',
      label: 'Charge the ruby dial to lock the Gravity Clock & brake the blade',
    },
    {
      id: 'gc-gate',
      type: 'open_gate',
      targetId: 'gate-gc',
      label: 'Catch the upward gravity shift to lift the weight & open the shutter',
    },
    {
      id: 'gc-heart',
      type: 'charge_receiver',
      targetId: 'receiver-gc-heart',
      label: 'Awaken the Sapphire Gravity Heart',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER XIII · THE GRAVITY CLOCK',
    spawnPad: { x: 130, y: 625, radius: 38, label: 'CLOCK' },
    conduits: [
      {
        drivenBy: 'receiver-gc-lock',
        points: [
          { x: 600, y: 460 },
          { x: 700, y: 460 },
          { x: 700, y: 320 },
        ],
      },
      {
        drivenBy: 'receiver-gc-heart',
        points: [
          { x: 1115, y: 425 },
          { x: 1115, y: 233 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-13',
      x: 110,
      y: 230,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-gc',
      x: 300,
      y: 230,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  filters: [
    {
      id: 'filter-gc-ruby',
      x: 300,
      y: 345,
      length: 84,
      angle: 0,
      color: PALETTE.rubyBeam,
      transmittance: 0.98,
    },
  ],
  mirrors: [
    {
      id: 'mirror-gc-ruby',
      x: 300,
      y: 460,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-gc-plumb',
      x: 930,
      y: 230,
      length: 108,
      angle: -0.15,
      gravityMirror: true,
      normalAngle: -0.15,
      invertedAngle: Math.PI / 4,
      pivotSpeed: 6,
      rotatable: false,
      fixed: true,
    },
  ],
  relays: [
    {
      id: 'relay-gc-core',
      x: 930,
      y: 425,
      radius: 22,
      requiredColor: PALETTE.sunbeamGold,
      outputColor: PALETTE.sapphireBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
  ],
  walls: [
    {
      id: 'gc-shelf-floor',
      p1: { x: 450, y: 560 },
      p2: { x: 720, y: 560 },
      thickness: 22,
    },
    {
      id: 'gc-shelf-ceiling',
      p1: { x: 450, y: 120 },
      p2: { x: 720, y: 120 },
      thickness: 22,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-gc-ceiling',
      x: 585,
      y: 138,
      width: 84,
    },
  ],
  weights: [
    {
      id: 'weight-gc',
      x: 585,
      y: 520,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-gc',
      p1: { x: 490, y: 175 },
      p2: { x: 490, y: 295 },
      drivenBy: 'plate-gc-ceiling',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-gc-sweeper',
      type: 'sweeper',
      x: 700,
      y: 320,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.1,
      phaseOffset: 0.25,
      blocksLight: true,
      brakedBy: 'receiver-gc-lock',
      brakeThreshold: 0.45,
    },
    {
      id: 'hazard-gc-piston',
      type: 'piston',
      p1: { x: 805, y: 650 },
      p2: { x: 805, y: 520 },
      radius: 18,
      period: 3.3,
      phaseOffset: 0.4,
    },
  ],
  receivers: [
    {
      id: 'receiver-gc-lock',
      x: 600,
      y: 460,
      radius: 30,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-gc-lock',
    },
    {
      id: 'receiver-gc-heart',
      x: 1115,
      y: 425,
      radius: 34,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-gc-1',
    },
  ],
  gears: [
    {
      id: 'gear-gc-lock',
      x: 600,
      y: 460,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-gc-1',
      x: 1115,
      y: 425,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-gc-2',
      x: 1115,
      y: 329,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-gc-3',
      x: 1115,
      y: 233,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driven',
    },
  ],
};
