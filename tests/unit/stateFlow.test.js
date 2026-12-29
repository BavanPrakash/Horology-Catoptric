import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';

describe('Main screen TITLE -> PLAYING state flow', () => {
  it('loads into live TITLE state, animates ambient time, ignores drag, and starts on Enter', () => {
    const engine = new GameEngine();
    const onStart = vi.fn();
    engine.eventBus.on('game:started', onStart);

    engine.loadLevel(level01Chronometer, { showTitle: true });
    expect(engine.stateMachine.current).toBe(GAME_STATES.TITLE);
    expect(engine.selectedMirrorId).toBeNull();

    // Ambient clockwork advances while main title overlay is displayed
    engine.update(0.25);
    expect(engine.time).toBeCloseTo(0.25);

    // Mirror selection/drag ignored on title screen
    engine.handlePointerDown({ x: 380, y: 390 });
    expect(engine.draggingMirrorId).toBeNull();

    // Pressing Enter enters PLAYING cleanly and selects the first mirror
    engine.handleKeyDown({ key: 'enter', shiftKey: false });
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
    expect(engine.selectedMirrorId).toBe('mirror-1');
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
