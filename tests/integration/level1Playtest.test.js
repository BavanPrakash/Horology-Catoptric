import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { validateLevelCompletion } from '@/game/ObjectiveTracker.js';
import { LEVELS } from '@/levels/index.js';

describe('Level I playtest, objective validation & chamber progression', () => {
  it('starts cleanly with deflected sunbeam away from the central pillar and all objectives pending', () => {
    const engine = new GameEngine({ levels: LEVELS });
    engine.loadLevelByIndex(0);

    expect(engine.currentLevelIndex).toBe(0);
    expect(engine.level.hitElementIds).toContain('mirror-1');
    expect(engine.level.hitElementIds).not.toContain('mirror-2');
    expect(engine.level.receivers[0].lit).toBe(false);
    expect(engine.objectives.every((o) => !o.done)).toBe(true);

    const check = validateLevelCompletion(engine.objectives, engine.level);
    expect(check.valid).toBe(false);
    expect(check.remainingObjectives).toHaveLength(4);
    expect(check.unchargedReceivers).toEqual(['solar-dial-1']);
  });

  it('does NOT count a no-op click/release on a mirror as a move adjustment', () => {
    const engine = new GameEngine({ levels: LEVELS });
    engine.loadLevelByIndex(0);

    engine.handlePointerDown({ x: 380, y: 390 });
    engine.handlePointerUp();
    expect(engine.moves).toBe(0);
  });

  it('validates mouse-first completion (rotating mirrors without walking) with all objectives done', () => {
    const engine = new GameEngine({ levels: LEVELS });
    engine.loadLevelByIndex(0);

    // Solve directly via mirror interactions without moving the automaton
    engine.setMirrorAngle('mirror-1', -Math.PI / 4);
    engine.setMirrorAngle('mirror-2', -Math.PI / 4);
    engine.setMirrorAngle('mirror-3', Math.PI / 4);

    for (let i = 0; i < 72; i += 1) engine.update(1 / 60);

    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('advances cleanly from Chamber I to Chamber II on Enter, and reaches VICTORY after final chamber', () => {
    const engine = new GameEngine({ levels: LEVELS });
    const onVictory = vi.fn();
    engine.eventBus.on('game:victory', onVictory);

    engine.loadLevelByIndex(0);
    for (const m of engine.level.mirrors) {
      if (m.solutionAngle !== undefined) engine.setMirrorAngle(m.id, m.solutionAngle);
    }
    for (let i = 0; i < 72; i += 1) engine.update(1 / 60);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
    expect(engine.hasNextLevel()).toBe(true);

    // Press Enter on completion screen -> advances straight into Chamber II
    engine.eventBus.emit('input:keydown', { key: 'Enter', shiftKey: false });
    expect(engine.currentLevelIndex).toBe(1);
    expect(engine.level.id).toBe(LEVELS[1].id);
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
    expect(engine.moves).toBe(0);

    // Jump to final chamber (Chamber VIII: Slipping Mainspring) and complete -> triggers VICTORY state
    engine.loadLevelByIndex(LEVELS.length - 1);
    expect(engine.hasNextLevel()).toBe(false);
    engine.level.weights[0].x = engine.level.pressurePlates[0].x;
    engine.level.weights[0].y = 528;
    for (const el of [...(engine.level.mirrors ?? []), ...(engine.level.splitters ?? [])]) {
      if (el.solutionAngle !== undefined) engine.setMirrorAngle(el.id, el.solutionAngle);
    }
    for (let i = 0; i < 200; i += 1) engine.update(1 / 60);

    expect(engine.stateMachine.current).toBe(GAME_STATES.VICTORY);
    expect(onVictory).toHaveBeenCalledTimes(1);

    // Pressing Enter from VICTORY restarts campaign cleanly at Chamber I
    engine.eventBus.emit('input:keydown', { key: 'Enter', shiftKey: false });
    expect(engine.currentLevelIndex).toBe(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
  });
});
