import { PALETTE } from '@/core/constants.js';

/**
 * Chamber XII — "XII. The Zenith Dial" (12-Hour Grand Finale)
 *
 * The pinnacle of Horology Catoptric combining every system across the full watch dial:
 *  - Gravity inversion lifting a counterweight onto a ceiling pressure plate (opening gate-xii)
 *  - Crystal beam splitter + ruby filter energizing the brake dial (stopping the light-blocking blade
 *    & calming the slipping mainspring)
 *  - Gravity-responsive plumb-bob mirror swinging into 45° when inverted
 *  - Optical relay turret firing a full-power sapphire beam into the Zenith Crown 3-gear train
 *
 * Optical solution angles:
 *   splitter-xii:    Math.PI / 4
 *   mirror-xii-ruby: Math.PI / 4
 *   Invert gravity UP -> ceiling plate opens gate-xii & plumb-bob mirror aims into relay-xii-zenith!
 */
export const level12ZenithDial = {
  id: 'level-12-zenith-dial',
  title: 'XII. The Zenith Dial',
  subtitle: 'Full Horology',
  hint: 'Split light to brake the mainspring blade, then invert gravity (G) to lift the weight and swing the plumb-bob mirror into the sapphire relay!',
  spawn: { x: 125, y: 625 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  gravity: { x: 0, y: 980 },
  mainspring: {
    initialTension: 0.2,
    windRate: 0.14,
    unwindRate: 0.36,
    slipDuration: 1.5,
    speedBoost: 1.65,
    stabilizedBy: 'receiver-xii-brake',
  },
  objectives: [
    {
      id: 'xii-brake',
      type: 'charge_receiver',
      targetId: 'receiver-xii-brake',
      label: 'Power the ruby dial to brake the light-blocking blade',
    },
    {
      id: 'xii-gate',
      type: 'open_gate',
      targetId: 'gate-xii',
      label: 'Invert gravity (G) to lift the counterweight onto the ceiling plate',
    },
    {
      id: 'xii-zenith',
      type: 'charge_receiver',
      targetId: 'receiver-xii-zenith',
      label: 'Awaken the Sapphire Zenith Dial',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER XII · THE ZENITH DIAL',
    spawnPad: { x: 125, y: 625, radius: 40, label: 'ZENITH' },
    conduits: [
      {
        drivenBy: 'receiver-xii-brake',
        points: [
          { x: 640, y: 470 },
          { x: 730, y: 470 },
          { x: 730, y: 330 },
        ],
      },
      {
        drivenBy: 'receiver-xii-zenith',
        points: [
          { x: 1115, y: 435 },
          { x: 1115, y: 243 },
        ],
      },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter-12',
      x: 110,
      y: 240,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  splitters: [
    {
      id: 'splitter-xii',
      x: 300,
      y: 240,
      length: 108,
      angle: -0.18,
      rotatable: true,
      splitRatio: 0.5,
      solutionAngle: Math.PI / 4,
    },
  ],
  filters: [
    {
      id: 'filter-xii-ruby',
      x: 300,
      y: 355,
      length: 84,
      angle: 0,
      color: PALETTE.rubyBeam,
      transmittance: 0.98,
    },
  ],
  mirrors: [
    {
      id: 'mirror-xii-ruby',
      x: 300,
      y: 470,
      length: 108,
      angle: 1.15,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
    {
      id: 'mirror-xii-plumb',
      x: 930,
      y: 240,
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
      id: 'relay-xii-zenith',
      x: 930,
      y: 435,
      radius: 22,
      requiredColor: PALETTE.sunbeamGold,
      outputColor: PALETTE.sapphireBeam,
      outputAngle: 0,
      outputIntensity: 1,
    },
  ],
  walls: [
    {
      id: 'xii-shelf-floor',
      p1: { x: 450, y: 560 },
      p2: { x: 720, y: 560 },
      thickness: 22,
    },
    {
      id: 'xii-shelf-ceiling',
      p1: { x: 450, y: 120 },
      p2: { x: 720, y: 120 },
      thickness: 22,
    },
  ],
  gravityPads: [
    {
      id: 'pad-xii-flip',
      x: 225,
      y: 620,
      radius: 26,
    },
  ],
  pressurePlates: [
    {
      id: 'plate-xii-ceiling',
      x: 585,
      y: 138,
      width: 84,
    },
  ],
  weights: [
    {
      id: 'weight-xii',
      x: 585,
      y: 520,
      radius: 20,
    },
  ],
  gates: [
    {
      id: 'gate-xii',
      p1: { x: 505, y: 185 },
      p2: { x: 505, y: 305 },
      drivenBy: 'plate-xii-ceiling',
      speed: 2.8,
    },
  ],
  hazards: [
    {
      id: 'hazard-xii-sweeper',
      type: 'sweeper',
      x: 730,
      y: 330,
      length: 130,
      bladeWidth: 14,
      startAngle: -Math.PI * 0.78,
      endAngle: -Math.PI * 0.14,
      parkAngle: -Math.PI * 0.14,
      period: 3.1,
      phaseOffset: 0.25,
      blocksLight: true,
      brakedBy: 'receiver-xii-brake',
      brakeThreshold: 0.45,
    },
  ],
  receivers: [
    {
      id: 'receiver-xii-brake',
      x: 640,
      y: 470,
      radius: 30,
      requiredColor: PALETTE.rubyBeam,
      minIntensity: 0.35,
      chargeTime: 0.45,
      dischargeTime: 0.4,
      drivesGearId: 'gear-xii-brake',
    },
    {
      id: 'receiver-xii-zenith',
      x: 1115,
      y: 435,
      radius: 34,
      requiredColor: PALETTE.sapphireBeam,
      minIntensity: 0.4,
      chargeTime: 0.6,
      dischargeTime: 0.45,
      drivesGearId: 'gear-xii-1',
    },
  ],
  gears: [
    {
      id: 'gear-xii-brake',
      x: 640,
      y: 470,
      teeth: 12,
      radius: 48,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xii-1',
      x: 1115,
      y: 435,
      teeth: 14,
      radius: 56,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-xii-2',
      x: 1115,
      y: 339,
      teeth: 10,
      radius: 40,
      angle: 0.2,
      role: 'driven',
    },
    {
      id: 'gear-xii-3',
      x: 1115,
      y: 243,
      teeth: 14,
      radius: 56,
      angle: 0.1,
      role: 'driven',
    },
  ],
};
