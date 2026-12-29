import { PALETTE } from '@/core/constants.js';

/**
 * Chamber XIV — "XIV. The Sovereign Chronometer" (The Ultimate Puzzle)
 *
 * Unites every established optical and mechanical system in Horology Catoptric:
 *  - Golden emitter + crystal splitter + ruby & sapphire spectral filtering
 *  - Gravity Clock (4.5s oscillating) + polarity rune pad + slipping mainspring coil
 *  - Light-blocking sweeping mainspring (braked by ruby dial) + lower escapement piston
 *  - Rising brass counterweight + ceiling pressure plate + sliding shutter gate
 *  - Gravity-responsive plumb-bob mirror swinging into 45° on upward polarity
 *  - Optical relay turret re-emitting a fresh sapphire beam
 *  - Coupled dual-mirror linkage routing sapphire light onto a fixed brass reflector
 *  - Twin interlocking escapement gear trains & engraved golden energy conduits
 *
 * Optical solution angles:
 *   splitter-sov:    Math.PI / 4
 *   mirror-sov-ruby: Math.PI / 4
 *   mirror-sov-a:   -Math.PI / 4 (coupled mirror-sov-b aligns automatically to -Math.PI / 4!)
 *   Invert gravity UP -> ceiling plate opens gate-sov & plumb-bob mirror aims into relay-sov-core!
 */
export const level14SovereignChronometer = {
  id: 'level-14-sovereign-chronometer',
  title: 'XIV. The Sovereign Chronometer',
  subtitle: 'Ultimate Synthesis',
  hint: 'Lock the clock & calm the coil with ruby light, invert gravity (G) to lift the weight & swing the plumb-bob mirror, then align the coupled sapphire mirrors!',
  spawn: { x: 130, y: 625 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  gravityClock: {
    mode: 'oscillating',
    interval: 4.5,
    magnitude: 980,
    lockedBy: 'receiver-sov-lock',
    lockThreshold: 0.45,
  },
  mainspring: {
    initialTension: 0.25,
    windRate: 0.13,
    unwindRate: 0.38,
    slipDuration: 1.5,
    speedBoost: 1.65,
    stabilizedBy: 'receiver-sov-lock',
  },
  objectives: [
    {
      id: 'sov-1-lock',
      type: 'charge_receiver',
      targetId: 'receiver-sov-lock',
      label: 'Power the ruby dial to lock the clock, calm the coil & brake the blade',
    },
    {
      id: 'sov-2-gate',
      type: 'open_gate',
      targetId: 'gate-sov',
      label: 'Flip gravity upward to lift the counterweight onto the ceiling plate',
    },
    {
      id: 'sov-3-relay',
      type: 'hit_element',
      targetId: 'relay-sov-core',
      label: 'Bounce the golden beam off the plumb-bob mirror into the relay turret',
    },
    {
      id: 'sov-4-couple',
      type: 'hit_element',
      targetId: 'reflector-sov-east',
      label: 'Align the coupled mirrors to strike the eastern brass reflector',
    },
    {
      id: 'sov-5-crown',
      type: 'charge_receiver',
      targetId: 'receiver-sov-crown',
      label: 'Awaken the Sovereign Sapphire Crown',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER XIV · THE SOVEREIGN CHRONOMETER',
    spawnPad: { x: 130, y: 625, radius: 40, label: 'SOVEREIGN' },
    plates: [
      { x: 215, y: 145, width: 265, height: 375, label: 'RUBY GALLERY' },
      { x: 910, y: 145, width: 265, height: 345, label: 'SOVEREIGN CROWN' },
    ],
    conduits: [
      {
        drivenBy: 'receiver-sov-lock',
        points: [
          { x: 555, y: 455 },
          { x: 650, y: 455 },
          { x: 650, y: 300 },
        ],
      },
      {
        drivenBy: 'receiver-sov-crown',
        points: [
          { x: 1115, y: 415 },
          { x: 1115, y: 223 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-14',
      x: 110,
      y: 210,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-sov',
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
      id: 'filter-sov-ruby',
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
      id: 'mirror-sov-ruby',
      x: 285,
      y: 455,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-sov-plumb',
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
      id: 'mirror-sov-a',
      x: 975,
      y: 415,
      length: 108,
      angle: -0.22,
      rotatable: true,
      coupledTo: 'mirror-sov-b',
      couplingRatio: 1,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-sov-b',
      x: 975,
      y: 210,
      length: 108,
      angle: -0.22,
      rotatable: false,
      coupledFollower: true,
    },
    {
      id: 'reflector-sov-east',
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
      id: 'relay-sov-core',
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
      id: 'sov-shelf-floor',
      p1: { x: 430, y: 560 },
      p2: { x: 660, y: 560 },
      thickness: 22,
    },
    {
      id: 'sov-shelf-ceiling',
      p1: { x: 430, y: 120 },
      p2: { x: 660, y: 120 },
      thickness: 22,
    },
  ],
  gravityPads: [
    {
      id: 'pad-sov-flip',
      x: 230,
      y: 620,
      radius: 26,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-sov-ceiling',
      x: 545,
      y: 138,
      width: 82,
    },
  ],
  weights: [
    {
      id: 'weight-sov',
      x: 545,
      y: 520,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-sov',
      p1: { x: 435, y: 155 },
      p2: { x: 435, y: 275 },
      drivenBy: 'plate-sov-ceiling',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-sov-sweeper',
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
      brakedBy: 'receiver-sov-lock',
      brakeThreshold: 0.45,
    },
    {
      id: 'hazard-sov-piston',
      type: 'piston',
      p1: { x: 775, y: 650 },
      p2: { x: 775, y: 510 },
      radius: 18,
      period: 3.2,
      phaseOffset: 0.45,
    },
  ],
  receivers: [
    {
      id: 'receiver-sov-lock',
      x: 555,
      y: 455,
      radius: 28,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-sov-lock',
    },
    {
      id: 'receiver-sov-crown',
      x: 1115,
      y: 415,
      radius: 34,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-sov-1',
    },
  ],
  gears: [
    {
      id: 'gear-sov-lock',
      x: 555,
      y: 455,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-sov-1',
      x: 1115,
      y: 415,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-sov-2',
      x: 1115,
      y: 319,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-sov-3',
      x: 1115,
      y: 223,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driven',
    },
  ],
};
