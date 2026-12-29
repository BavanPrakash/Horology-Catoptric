import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';
import { level02Bifurcation } from '@/levels/level02_bifurcation.js';

describe('Level I progressive objectives & alignment feedback', () => {
  it('guides the player gradually from approach -> reflect -> route -> awaken gears', () => {
    const engine = new GameEngine();
    const completedIds = [];
    const alignedIds = [];
    engine.eventBus.on('objective:completed', ({ id }) => completedIds.push(id));
    engine.eventBus.on('mirror:aligned', ({ id }) => alignedIds.push(id));

    engine.loadLevel(level01Chronometer);
    expect(engine.objectives).toHaveLength(4);
    expect(engine.objectives[0].active).toBe(true);
    expect(engine.objectives.every((o) => !o.done)).toBe(true);

    // Beat 1: Walk near Mirror I
    engine.eventBus.emit('input:keydown', { key: 'd', shiftKey: false });
    engine.eventBus.emit('input:keydown', { key: 'w', shiftKey: false });
    for (let i = 0; i < 36; i += 1) engine.update(1 / 60);
    expect(completedIds).toContain('obj-approach');
    expect(engine.objectives[1].active).toBe(true);

    // Beat 2: Rotate Mirror I to reflect beam upward into Mirror II
    engine.eventBus.emit('input:clear');
    engine.setMirrorAngle('mirror-1', -Math.PI / 4);
    engine.update(1 / 60);
    expect(alignedIds).toContain('mirror-1');
    expect(completedIds).toContain('obj-reflect');
    expect(engine.objectives[2].active).toBe(true);

    // Beat 3: Align Mirrors II & III so beam reaches the solar dial
    engine.setMirrorAngle('mirror-2', -Math.PI / 4);
    engine.setMirrorAngle('mirror-3', Math.PI / 4);
    engine.update(1 / 60);
    expect(completedIds).toContain('obj-route');
    expect(engine.objectives[3].active).toBe(true);

    // Beat 4: Hold beam until solar dial charges, spinning the gears and unlocking Level I
    for (let i = 0; i < 72; i += 1) engine.update(1 / 60);
    expect(completedIds).toContain('obj-awaken');
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('creates fallback objectives for levels without custom onboarding steps', () => {
    const engine = new GameEngine();
    const onObj = vi.fn();
    engine.eventBus.on('objective:completed', onObj);
    engine.loadLevel(level02Bifurcation);
    expect(engine.objectives).toHaveLength(1);
    expect(engine.objectives[0].label).toContain('2 solar dials');
  });
});
