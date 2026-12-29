/**
 * Core logical world dimensions, optics limits, state IDs, and palette tokens.
 */

export const WORLD = Object.freeze({
  WIDTH: 1280,
  HEIGHT: 720,
});

export const OPTICS = Object.freeze({
  EPSILON: 1e-4,
  MAX_BOUNCES: 16,
  MAX_SEGMENTS: 64,
  DEFAULT_RAY_LENGTH: 1600,
  MIN_INTENSITY: 0.05,
});

export const TIMING = Object.freeze({
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.1,
});

export const GAME_STATES = Object.freeze({
  BOOT: 'boot',
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_COMPLETE: 'level_complete',
  VICTORY: 'victory',
});

export const PALETTE = Object.freeze({
  obsidian: '#0f0a06',
  mahogany: '#1d120a',
  walnut: '#2e1d10',
  brassDark: '#6b4714',
  brassMid: '#b6832e',
  brassBright: '#e8be66',
  brassGleam: '#fae19e',
  sunbeamCore: '#fff7d6',
  sunbeamGold: '#ffcb57',
  sunbeamAmber: '#e68d21',
  patinaTeal: '#498d84',
  ivory: '#fff6de',
  rubyBeam: '#ff6b5a',
  sapphireBeam: '#69c8ff',
});
