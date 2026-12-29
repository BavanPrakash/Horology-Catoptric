import { describe, expect, it } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { SaveManager } from '@/core/SaveManager.js';
import { GameEngine } from '@/game/GameEngine.js';
import { createPlayer, updatePlayer } from '@/game/Player.js';
import { LEVELS } from '@/levels/index.js';
import { validateLevel } from '@/levels/levelSchema.js';
import { invertGravity } from '@/mechanics/GravitySystem.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('Complete campaign sweep, horizontal gravity & performance checks', () => {
  it('supports horizontal gravity inversion and wall grounding during cyclical Gravity Clock phases', () => {
    const world = {
      bounds: { minX: 40, minY: 40, maxX: 1240, maxY: 680 },
      gravity: { x: -980, y: 0 },
      walls: [],
      emitters: [],
      mirrors: [],
      receivers: [],
    };
    const player = createPlayer(200, 360);
    for (let i = 0; i < 60; i += 1) {
      updatePlayer(player, { x: 0, y: 0 }, false, 1 / 60, world);
    }
    expect(player.grounded).toBe(true);
    expect(player.x).toBeCloseTo(58, 0);

    // Flipping horizontal gravity pulls cleanly to the right wall
    const flipped = invertGravity(world);
    expect(flipped).toEqual({ x: 980, y: 0 });
  });

  it('validates and completes all 15 chambers sequentially into Master Horologist VICTORY', () => {
    const save = new SaveManager(createMemoryStorage());
    const engine = new GameEngine({ levels: LEVELS });
    engine.loadLevelByIndex(0);

    for (let idx = 0; idx < LEVELS.length; idx += 1) {
      const def = LEVELS[idx];
      expect(validateLevel(def).valid).toBe(true);
      expect(engine.currentLevelIndex).toBe(idx);
      expect(engine.moves).toBe(0);
      expect(engine.elapsedTime).toBe(0);

      // Align rotatable optics
      for (const el of [...(engine.level.mirrors ?? []), ...(engine.level.splitters ?? [])]) {
        if (el.solutionAngle !== undefined) {
          engine.setMirrorAngle(el.id, el.solutionAngle);
        }
      }

      // Position counterweight on floor plate for Chambers IV, VI, VIII, X
      if (
        def.id === 'level-04-pendulum' ||
        def.id === 'level-06-polarity' ||
        def.id === 'level-08-slipping-mainspring' ||
        def.id === 'level-10-broken-escapement'
      ) {
        engine.level.weights[0].x = engine.level.pressurePlates[0].x;
        engine.level.weights[0].y = engine.level.pressurePlates[0].y - 24;
      }

      // Flip gravity upward for ceiling-plate + plumb-bob Chambers XI–XV
      if (idx >= 10) {
        engine.toggleGravity();
      }

      for (let f = 0; f < 270; f += 1) {
        engine.update(1 / 60);
        if (
          engine.stateMachine.current === GAME_STATES.LEVEL_COMPLETE ||
          engine.stateMachine.current === GAME_STATES.VICTORY
        ) {
          break;
        }
      }

      const expectedState =
        idx === LEVELS.length - 1 ? GAME_STATES.VICTORY : GAME_STATES.LEVEL_COMPLETE;
      expect(engine.stateMachine.current).toBe(expectedState);
      expect(engine.objectives.every((o) => o.done)).toBe(true);

      save.recordCompletion(def.id, engine.moves, engine.elapsedTime);

      if (idx < LEVELS.length - 1) {
        engine.nextLevel();
      }
    }

    const summary = save.getCampaignSummary(LEVELS.length);
    expect(summary.cleared).toBe(LEVELS.length);
    expect(summary.rank).toBe('Master Horologist');
  });
});
