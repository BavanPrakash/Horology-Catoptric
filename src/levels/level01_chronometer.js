import { PALETTE } from '@/core/constants.js';

/**
 * Chamber I — "I. The Chronometer Gate" (First Playable Chamber)
 *
 * Establishes the antique pocket-watch environment, illuminated starting alcove,
 * introductory catoptric mirror alignment, engraved energy conduits, and a
 * glowing 3-gear interlocking escapement train.
 *
 * Optical solution angles:
 *   mirror-1: -Math.PI / 4  (reflects horizontal sunbeam straight UP)
 *   mirror-2: -Math.PI / 4  (reflects upward beam straight RIGHT across the central strut)
 *   mirror-3:  Math.PI / 4  (reflects rightward beam straight DOWN into the solar dial)
 */
export const level01Chronometer = {
  id: 'level-01-chronometer',
  title: 'I. The Chronometer Gate',
  subtitle: 'First Alignment',
  hint: 'Move: WASD / Arrows (Shift for precision) · Rotate nearby mirror: Q / E or drag · Reset: R',
  spawn: { x: 210, y: 520 },
  bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
  objectives: [
    {
      id: 'obj-approach',
      type: 'reach_element',
      targetId: 'mirror-1',
      label: 'Approach the first brass mirror',
    },
    {
      id: 'obj-reflect',
      type: 'hit_element',
      targetId: 'mirror-2',
      label: 'Rotate Mirror I to reflect the sunbeam upward',
    },
    {
      id: 'obj-route',
      type: 'light_receiver',
      targetId: 'solar-dial-1',
      label: 'Steer the upper beam into the solar dial',
    },
    {
      id: 'obj-awaken',
      type: 'charge_receiver',
      targetId: 'solar-dial-1',
      label: 'Hold alignment to awaken the clockwork gears',
    },
  ],
  environment: {
    plaqueTitle: 'CHAMBER I · FIRST ALIGNMENT',
    spawnPad: { x: 210, y: 520, radius: 44, label: 'START' },
    // Subtle recessed brass drafting plates grounding the optical machinery
    plates: [
      { x: 90, y: 145, width: 350, height: 310, label: 'INCIDENT GALLERY' },
      { x: 750, y: 140, width: 300, height: 420, label: 'ESCAPEMENT VAULT' },
    ],
    // Engraved golden floor conduits that light up as the solar dial charges
    conduits: [
      {
        drivenBy: 'solar-dial-1',
        points: [
          { x: 820, y: 470 },
          { x: 932, y: 470 },
          { x: 932, y: 342 },
          { x: 1090, y: 342 },
        ],
      },
      {
        drivenBy: 'solar-dial-1',
        points: [
          { x: 820, y: 470 },
          { x: 820, y: 600 },
          { x: 1120, y: 600 },
        ],
      },
    ],
    // Ornamental ambient brass archways framing the chamber walls
    arches: [
      { x: 600, y: 290, radius: 52 },
    ],
    // Subtle architectural floor mounts linking emitter, mirrors, and dial
    rails: [
      { p1: { x: 130, y: 390 }, p2: { x: 380, y: 390 } },
      { p1: { x: 380, y: 390 }, p2: { x: 380, y: 200 } },
      { p1: { x: 380, y: 200 }, p2: { x: 820, y: 200 } },
      { p1: { x: 820, y: 200 }, p2: { x: 820, y: 470 } },
    ],
    // Non-blocking decorative pocket-watch pinions softly turning inside the chamber
    ambientGears: [
      { x: 165, y: 235, radius: 46, teeth: 12, speed: 0.28 },
      { x: 248, y: 235, radius: 37, teeth: 10, speed: -0.34 },
      { x: 1090, y: 342, radius: 52, teeth: 14, speed: 0.22 },
    ],
  },
  emitters: [
    {
      id: 'sun-emitter',
      x: 130,
      y: 390,
      angle: 0,
      color: PALETTE.sunbeamGold,
      intensity: 1,
    },
  ],
  mirrors: [
    {
      id: 'mirror-1',
      x: 380,
      y: 390,
      length: 108,
      angle: -0.22,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-2',
      x: 380,
      y: 200,
      length: 108,
      angle: -1.15,
      rotatable: true,
      solutionAngle: -Math.PI / 4,
    },
    {
      id: 'mirror-3',
      x: 820,
      y: 200,
      length: 108,
      angle: 0.35,
      rotatable: true,
      solutionAngle: Math.PI / 4,
    },
  ],
  walls: [
    {
      id: 'escapement-pillar',
      p1: { x: 600, y: 290 },
      p2: { x: 600, y: 545 },
      thickness: 22,
    },
  ],
  receivers: [
    {
      id: 'solar-dial-1',
      x: 820,
      y: 470,
      radius: 34,
      requiredColor: PALETTE.sunbeamGold,
      chargeTime: 0.7,
      dischargeTime: 0.45,
      drivesGearId: 'gear-main',
    },
  ],
  gears: [
    {
      id: 'gear-main',
      x: 820,
      y: 470,
      teeth: 16,
      radius: 64,
      angle: 0,
      role: 'driver',
    },
    {
      id: 'gear-mid',
      x: 932,
      y: 470,
      teeth: 12,
      radius: 48,
      angle: 0.25,
      role: 'driven',
    },
    {
      id: 'gear-escapement',
      x: 932,
      y: 342,
      teeth: 20,
      radius: 80,
      angle: 0.12,
      role: 'driven',
    },
  ],
};
