import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from '../config.js';
import { DEFAULT_GRAVITY_CONFIG, createGravityBody } from '../gravity.js';
import { createSunSource } from '../light.js';
import { createReceiver } from '../receivers.js';

/**
 * Creates the Phase 14 foundation configuration for Level 4: The Gravity Clock.
 * Provides configurable advanced gravity mechanics, boundary/obstacle collision
 * support, and clean initial state without implementing the full Level 4 puzzle yet.
 */
export function createLevel4Config() {
  const width = DEFAULT_CANVAS_WIDTH;
  const height = DEFAULT_CANVAS_HEIGHT;
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;

  const gravityConfig = {
    ...DEFAULT_GRAVITY_CONFIG,
    enabled: true,
    acceleration: 320,
    maxSpeed: 260,
    damping: 1.4,
    maxSubstepSeconds: 1 / 120,
    restitution: 0,
    solidObstacles: true,
  };

  const gravityBody = createGravityBody({
    id: 'l4-gravity-core',
    x: cx,
    y: cy - 48,
    radius: 13,
    gravityScale: 1,
  });

  const obstacles = [
    {
      id: 'l4-clock-shelf-south',
      kind: 'bronze-plinth',
      x: cx - 60,
      y: cy + 56,
      width: 120,
      height: 18,
      material: 'aged-bronze',
      blocksBody: true,
      label: 'Clockwork Anchor Shelf',
    },
    {
      id: 'l4-clock-shelf-north',
      kind: 'brass-bridge',
      x: cx - 48,
      y: cy - 134,
      width: 96,
      height: 16,
      material: 'antique-brass',
      blocksBody: true,
      label: 'Crown Balance Bridge',
    },
  ];

  // Minimal optical baseline for Phase 14 (receiver intentionally unilluminated until Phase 15)
  const sunSource = createSunSource({
    x: 340,
    y: 232,
    direction: { x: 1, y: 0 },
    maxLength: 1400,
    maxReflections: 10,
    intensity: 1,
  });

  const receivers = [
    {
      ...createReceiver({
        id: 'level4-receiver-1',
        x: 604,
        y: cy,
        radius: 22,
      }),
      label: 'SOLAR',
    },
  ];

  const decorativeObjects = [
    {
      id: 'l4-deco-gear-nw',
      kind: 'gear',
      x: 358,
      y: 196,
      radius: 22,
      teeth: 12,
      spokes: 4,
      speed: 0.32,
      phase: 0.2,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      id: 'l4-deco-gear-se',
      kind: 'gear',
      x: 618,
      y: 438,
      radius: 24,
      teeth: 14,
      spokes: 5,
      speed: -0.28,
      phase: 0.4,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: true,
    },
  ];

  return {
    id: 4,
    name: 'The Gravity Clock',
    difficulty: 'Expert',
    canvas: { width, height },
    chamber: { cx, cy, outerRadius, innerRadius },
    gravityConfig,
    gravityBody,
    sunSource,
    reflectors: [],
    receivers,
    obstacles,
    decorativeObjects,
  };
}
