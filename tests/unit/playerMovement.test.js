import { describe, expect, it } from 'vitest';
import { GameEngine } from '@/game/GameEngine.js';
import { createPlayer, PLAYER_CONFIG, updatePlayer } from '@/game/Player.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';

describe('Player precision movement & keyboard controls', () => {
  const emptyWorld = {
    bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
    walls: [],
    emitters: [],
    mirrors: [],
    receivers: [],
  };

  it('accelerates smoothly, normalizes diagonals, and decelerates cleanly to rest', () => {
    const player = createPlayer(500, 360);
    for (let i = 0; i < 30; i += 1) {
      updatePlayer(player, { x: 1, y: 1 }, false, 1 / 60, emptyWorld);
    }
    const diagSpeed = Math.hypot(player.vx, player.vy);
    expect(diagSpeed).toBeCloseTo(PLAYER_CONFIG.MAX_SPEED, 0);

    // Release input — velocity settles back to exact zero
    for (let i = 0; i < 20; i += 1) {
      updatePlayer(player, { x: 0, y: 0 }, false, 1 / 60, emptyWorld);
    }
    expect(player.vx).toBe(0);
    expect(player.vy).toBe(0);
    expect(player.moving).toBe(false);
  });

  it('slows down accurately when precision focus mode (Shift) is active', () => {
    const player = createPlayer(500, 360);
    for (let i = 0; i < 30; i += 1) {
      updatePlayer(player, { x: 1, y: 0 }, true, 1 / 60, emptyWorld);
    }
    expect(player.vx).toBeCloseTo(
      PLAYER_CONFIG.MAX_SPEED * PLAYER_CONFIG.PRECISION_MULTIPLIER,
      0
    );
    expect(player.precisionMode).toBe(true);
  });

  it('slides cleanly along a vertical brass wall without snagging or penetrating', () => {
    const player = createPlayer(560, 400);
    const world = {
      ...emptyWorld,
      walls: [{ id: 'w1', p1: { x: 600, y: 250 }, p2: { x: 600, y: 550 }, thickness: 22 }],
    };

    // Push diagonally right + up into the bulkhead
    for (let i = 0; i < 45; i += 1) {
      updatePlayer(player, { x: 1, y: -1 }, false, 1 / 60, world);
    }
    // Blocked horizontally at 600 - 11 - 18 = 571, yet slid upward smoothly!
    expect(player.x).toBeLessThanOrEqual(571.01);
    expect(player.y).toBeLessThan(320);
    expect(player.obstacleHit).toBe(true);
  });

  it('moves via WASD and Arrow keys in GameEngine, detects nearby mirror, and clears keys on blur', () => {
    const engine = new GameEngine();
    engine.loadLevel(level01Chronometer);
    const startX = engine.player.x;
    const startY = engine.player.y;

    // Move right + up toward mirror-1 (380, 390) using WASD + Arrows
    engine.eventBus.emit('input:keydown', { key: 'd', shiftKey: false });
    engine.eventBus.emit('input:keydown', { key: 'ArrowUp', shiftKey: false });
    for (let i = 0; i < 36; i += 1) {
      engine.update(1 / 60);
    }
    expect(engine.player.x).toBeGreaterThan(startX + 80);
    expect(engine.player.y).toBeLessThan(startY - 80);
    expect(engine.player.nearestMirrorId).toBe('mirror-1');

    // Rotate nearby mirror using E key
    const beforeAngle = engine.level.mirrors[0].angle;
    engine.eventBus.emit('input:keydown', { key: 'e', shiftKey: false });
    expect(engine.level.mirrors[0].angle).not.toBeCloseTo(beforeAngle);

    // Clear stuck keys (simulates window blur)
    engine.eventBus.emit('input:clear');
    expect(engine.getMoveInput()).toEqual({
      x: 0,
      y: 0,
      jumpPressed: false,
      jumpHeld: false,
    });
  });
});
