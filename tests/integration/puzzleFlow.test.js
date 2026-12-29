import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';

describe('Integration: Chronometer Gate puzzle flow', () => {
  it('misses initially, charges receiver & spins gear train when aligned, and unlocks level', () => {
    const engine = new GameEngine();
    const onComplete = vi.fn();
    engine.eventBus.on('level:complete', onComplete);

    engine.loadLevel(level01Chronometer);
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);

    // Step briefly before aligning — solar dial should remain unlit and gears still
    for (let i = 0; i < 10; i += 1) {
      engine.update(1 / 60);
    }
    expect(engine.level.receivers[0].lit).toBe(false);
    expect(engine.level.gears[0].angle).toBe(0);

    // Align mirrors to their exact optical solution angles
    for (const mirror of level01Chronometer.mirrors) {
      engine.setMirrorAngle(mirror.id, mirror.solutionAngle);
    }

    // Step 1.2 seconds so the solar dial reaches 100% charge and spins the escapement train
    for (let i = 0; i < 72; i += 1) {
      engine.update(1 / 60);
    }

    expect(engine.level.receivers[0].lit).toBe(true);
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[1].angularVelocity).toBeLessThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Reset restores clean starting state
    engine.resetLevel();
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
    expect(engine.level.receivers[0].charge).toBe(0);
    expect(engine.moves).toBe(0);
  });
});
