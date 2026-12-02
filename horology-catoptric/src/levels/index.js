import { createLevel1Config } from './level1.js';
import { createLevel2Config } from './level2.js';
import { createLevel3Config } from './level3.js';
import { createLevel4Config } from './level4.js';

const DEFAULT_LEVEL_FACTORIES = new Map([
  [1, createLevel1Config],
  [2, createLevel2Config],
  [3, createLevel3Config],
  [4, createLevel4Config],
]);

/**
 * Creates an extensible level manager prepared for Levels 1–5.
 * Currently registers Levels 1 and 2 by default.
 *
 * @param {Map<number, Function>} [levelFactories]
 */
export function createLevelManager(levelFactories = DEFAULT_LEVEL_FACTORIES) {
  let activeLevel = null;

  function loadLevel(levelId = 1) {
    const factory = levelFactories.get(levelId);
    if (!factory) {
      throw new Error(
        `Level ${levelId} is not available yet. Supported levels: ${[...levelFactories.keys()].join(', ')}.`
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
    return [...levelFactories.keys()];
  }

  return {
    loadLevel,
    getActiveLevel,
    resetActiveLevel,
    getSupportedLevelIds,
  };
}
