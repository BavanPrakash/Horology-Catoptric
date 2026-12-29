import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';
import { level04Pendulum } from '@/levels/level04_pendulum.js';

describe('Game state management & puzzle interactions', () => {
  it('pauses cleanly, freezes timer/movement, clears held keys, and resumes', () => {
    const engine = new GameEngine();
    const onPause = vi.fn();
    const onResume = vi.fn();
    engine.eventBus.on('game:paused', onPause);
    engine.eventBus.on('game:resumed', onResume);

    engine.loadLevel(level01Chronometer);
    engine.eventBus.emit('input:keydown', { key: 'd', shiftKey: false });
    engine.update(0.25);
    const timeBeforePause = engine.elapsedTime;
    const xBeforePause = engine.player.x;

    // Pause via Escape key
    engine.eventBus.emit('input:keydown', { key: 'Escape', shiftKey: false });
    expect(engine.stateMachine.current).toBe(GAME_STATES.PAUSED);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(engine.getMoveInput().x).toBe(0);

    // Simulation remains frozen while paused
    engine.update(0.5);
    expect(engine.elapsedTime).toBe(timeBeforePause);
    expect(engine.player.x).toBe(xBeforePause);

    // Resume via P key
    engine.eventBus.emit('input:keydown', { key: 'p', shiftKey: false });
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
    expect(onResume).toHaveBeenCalledTimes(1);

    // Return to title resets cleanly into live title state
    engine.returnToTitle();
    expect(engine.stateMachine.current).toBe(GAME_STATES.TITLE);
  });

  it('toggles gravity direction in gravity chambers via G key and snaps near 15° detents', () => {
    const engine = new GameEngine();
    const onInvert = vi.fn();
    engine.eventBus.on('gravity:inverted', onInvert);

    engine.loadLevel(level04Pendulum);
    expect(engine.level.gravity.y).toBeGreaterThan(0);

    engine.eventBus.emit('input:keydown', { key: 'g', shiftKey: false });
    expect(engine.level.gravity.y).toBeLessThan(0);
    expect(onInvert).toHaveBeenCalledTimes(1);

    // Verify 15° magnetic watchmaker detent snap (angle ~45.8° snaps cleanly to 45°)
    const near45 = Math.PI / 4 + 0.015;
    expect(engine._applyDetentSnap(near45)).toBeCloseTo(Math.PI / 4, 6);
  });
});
