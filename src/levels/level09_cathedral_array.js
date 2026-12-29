import { PALETTE } from '@/core/constants.js';

/**
 * Chamber IX — "IX. The Cathedral Array"
 * Intricate interconnected dual-color reflection lattice featuring:
 *  - Central crystal beam splitter branching into Sapphire (North) & Ruby (South) wings
 *  - Opposite-ratio (-1) coupled dual-mirror linkage aligning both wings in symmetry
 *  - Two Optical Relay Repeaters re-emitting full-intensity Sapphire & Ruby beams
 *  - Three fixed antique brass reflectors completing the cathedral diamond geometry
 *  - Twin independent interlocking escapement gear towers
 *
 * Optical solution angles:
 *   splitter-cat: -Math.PI / 4
 *   mirror-cat-n: -Math.PI / 4 (coupled mirror-cat-s rotates oppositely to +Math.PI / 4!)
 */
export const level09CathedralArray = {
  id: 'level-09-cathedral-array',
  title: 'IX. The Cathedral Array',
  subtitle: 'Interconnected Symmetry',
  hint: 'Split the sunbeam into sapphire and ruby wings — the counter-geared mirrors align both relay turrets in unison!',
  spawn: { x: 160, y: 560 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  environment: {
    plaqueTitle: 'CHAMBER IX · THE CATHEDRAL ARRAY',
    spawnPad: { x: 160, y: 560, radius: 40, label: 'NAVE' },
    plates: [
      { x: 225, y: 120, width: 410, height: 110, label: 'SAPPHIRE TRANSEPT' },
      { x: 440, y: 490, width: 690, height: 115, label: 'RUBY TRANSEPT' },
    ],
    conduits: [
      {
        drivenBy: 'receiver-vault-sapphire',
        points: [
          { x: 920, y: 305 },
          { x: 920, y: 401 },
        ],
      },
      {
        drivenBy: 'receiver-vault-ruby',
        points: [
          { x: 1060, y: 305 },
          { x: 1060, y: 401 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-9',
      x: 110,
      y: 360,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-cat',
      x: 300,
      y: 360,
      length: 108,
      angle: 0.2,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: -Math.PI / 4,
    },
  ],
  filters: [
    {
      id: 'filter-cat-sapphire',
      x: 300,
      y: 275,
      length: 84,
      angle: 0,
      color: PALETTE.sapphireBeam,
      transmittance: 0.98,
    },
    {
      id: 'filter-cat-ruby',
      x: 395,
      y: 360,
      length: 84,
      angle: Math.PI / 2,
      color: PALETTE.rubyBeam,
      transmittance: 0.98,
    },
  ],
  mirrors: [
    {
      id: 'mirror-cat-n',
      x: 300,
      y: 175,
      length: 108,
      angle: -0.25,
      rotatable: true,
      coupledTo: 'mirror-cat-s',
      couplingRatio: -1,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-cat-s',
      x: 510,
      y: 360,
      length: 108,
      angle: 0.25,
      rotatable: false,
      coupledFollower: true,
    },
    {
      id: 'reflector-cat-ne',
      x: 920,
      y: 175,
      length: 108,
      angle: Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'reflector-cat-se',
      x: 510,
      y: 545,
      length: 108,
      angle: Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
    {
      id: 'reflector-cat-final',
      x: 1060,
      y: 545,
      length: 108,
      angle: -Math.PI / 4,
      rotatable: false,
      fixed: true,
    },
  ],
  relays: [
    {
      id: 'relay-sapphire',
      x: 570,
      y: 175,
      radius: 22,
      requiredColor: PALETTE.sapphireBeam,
      outputColor: PALETTE.sapphireBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
    {
      id: 'relay-ruby',
      x: 740,
      y: 545,
      radius: 22,
      requiredColor: PALETTE.rubyBeam,
      outputColor: PALETTE.rubyBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
  ],
  receivers: [
    {
      id: 'receiver-vault-sapphire',
      x: 920,
      y: 305,
      radius: 30,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-cat-n',
    },
    {
      id: 'receiver-vault-ruby',
      x: 1060,
      y: 305,
      radius: 30,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.4,
      chargeTime: 0.65,
      dischargeTime: 0.45,
      drivesGearId: 'gear-cat-s',
    },
  ],
  gears: [
    {
      id: 'gear-cat-n',
      x: 920,
      y: 305,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-cat-center-n',
      x: 920,
      y: 401,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-cat-s',
      x: 1060,
      y: 305,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driver',
    },
    {
      id: 'gear-cat-center-s',
      x: 1060,
      y: 401,
      teeth: 10,
      radius: 40,
      angle: 0.35,
      role: 'driven',
    },
  ],
};
