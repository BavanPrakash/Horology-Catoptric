import { createLevel1Config } from './level1.js';
import { createLevel2Config } from './level2.js';

const LEVEL_FACTORIES = new Map([
  [1, createLevel1Config],
  [2, createLevel2Config],
]);

/**
 * Creates an extensible level manager prepared for Levels 1–5.
 * Currently supports loading and resetting Levels 1 and 2.
 */
export function createLevelManager() {
  let activeLevel = null;

  function loadLevel(levelId = 1) {
    const factory = LEVEL_FACTORIES.get(levelId);
    if (!factory) {
      throw new Error(
        `Level ${levelId} is not available yet. Supported levels: ${[...LEVEL_FACTORIES.keys()].join(', ')}.`
      );
    }

    activeLevel = factory();
    return activeLevel;
  }

  function getActiveLevel() {
    return activeLevel;
  }

  function resetActiveLevel() {
    const targetId = activeLevel?.id ?? 1;
    return loadLevel(targetId);
  }

  function getSupportedLevelIds() {
    return [...LEVEL_FACTORIES.keys()];
  }

  return {
    loadLevel,
    getActiveLevel,
    resetActiveLevel,
    getSupportedLevelIds,
  };
}
