import { createLevel1Config } from './level1.js';

const LEVEL_FACTORIES = new Map([[1, createLevel1Config]]);

/**
 * Creates an extensible level manager prepared for Levels 1–5.
 * Currently supports loading and resetting Level 1 only.
 */
export function createLevelManager() {
  let activeLevel = null;

  function loadLevel(levelId = 1) {
    const factory = LEVEL_FACTORIES.get(levelId);
    if (!factory) {
      throw new Error(
        `Level ${levelId} is not available yet. Only Level 1 is implemented in Phase 6.`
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
