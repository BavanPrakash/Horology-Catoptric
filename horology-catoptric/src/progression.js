export const TOTAL_LEVELS = 5;
export const PROGRESSION_STORAGE_KEY = 'horology-catoptric-progression-v1';

function getSafeLocalStorage() {
  try {
    if (
      typeof globalThis.localStorage !== 'undefined' &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function defaultProgress() {
  return {
    highestUnlockedLevel: 1,
    completedLevels: [],
    gameCompleted: false,
  };
}

/**
 * Parses and strictly validates persisted progression JSON.
 * Falls back to Level 1 only on any invalid, tampered, or non-sequential data.
 *
 * @param {string | null} raw
 */
function parseSavedProgress(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return defaultProgress();
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultProgress();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaultProgress();
  }

  const { highestUnlockedLevel, completedLevels } = parsed;
  if (
    !Number.isInteger(highestUnlockedLevel) ||
    highestUnlockedLevel < 1 ||
    highestUnlockedLevel > TOTAL_LEVELS
  ) {
    return defaultProgress();
  }

  if (!Array.isArray(completedLevels)) {
    return defaultProgress();
  }

  const sortedUnique = [...new Set(completedLevels)].sort((a, b) => a - b);
  if (sortedUnique.length !== completedLevels.length || sortedUnique.length > TOTAL_LEVELS) {
    return defaultProgress();
  }

  // Enforce strict contiguous completion [1, 2, ..., k]
  for (let i = 0; i < sortedUnique.length; i += 1) {
    if (!Number.isInteger(sortedUnique[i]) || sortedUnique[i] !== i + 1) {
      return defaultProgress();
    }
  }

  const expectedHighest = Math.min(TOTAL_LEVELS, sortedUnique.length + 1);
  if (highestUnlockedLevel !== expectedHighest) {
    return defaultProgress();
  }

  return {
    highestUnlockedLevel,
    completedLevels: sortedUnique,
    gameCompleted: sortedUnique.length === TOTAL_LEVELS,
  };
}

/**
 * Creates a sequential level progression manager supporting Levels 1–5
 * with safe localStorage persistence.
 *
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null }} [options]
 */
export function createProgressionManager(options = {}) {
  const storage = options.storage !== undefined ? options.storage : getSafeLocalStorage();

  let initialState = defaultProgress();
  if (storage && typeof storage.getItem === 'function') {
    try {
      initialState = parseSavedProgress(storage.getItem(PROGRESSION_STORAGE_KEY));
    } catch {
      initialState = defaultProgress();
    }
  }

  let highestUnlockedLevel = initialState.highestUnlockedLevel;
  const completedSet = new Set(initialState.completedLevels);
  let gameCompleted = initialState.gameCompleted;

  function getSnapshot() {
    return {
      highestUnlockedLevel,
      completedLevels: [...completedSet].sort((a, b) => a - b),
      gameCompleted,
    };
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      storage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(getSnapshot()));
    } catch {
      // Ignore storage quota / security errors gracefully
    }
  }

  function isLevelUnlocked(levelId) {
    return (
      Number.isInteger(levelId) &&
      levelId >= 1 &&
      levelId <= TOTAL_LEVELS &&
      levelId <= highestUnlockedLevel
    );
  }

  function isLevelCompleted(levelId) {
    return Number.isInteger(levelId) && completedSet.has(levelId);
  }

  function completeLevel(levelId) {
    if (!isLevelUnlocked(levelId) || completedSet.has(levelId)) {
      return {
        changed: false,
        completedLevel: levelId,
        newlyUnlockedLevel: null,
        gameCompleted,
        snapshot: getSnapshot(),
      };
    }

    completedSet.add(levelId);

    let newlyUnlockedLevel = null;
    if (levelId < TOTAL_LEVELS) {
      const nextLevel = levelId + 1;
      if (nextLevel > highestUnlockedLevel) {
        highestUnlockedLevel = nextLevel;
        newlyUnlockedLevel = nextLevel;
      }
    } else {
      gameCompleted = true;
    }

    persist();

    return {
      changed: true,
      completedLevel: levelId,
      newlyUnlockedLevel,
      gameCompleted,
      snapshot: getSnapshot(),
    };
  }

  function resetProgress() {
    highestUnlockedLevel = 1;
    completedSet.clear();
    gameCompleted = false;
    if (typeof storage?.removeItem === 'function') {
      try {
        storage.removeItem(PROGRESSION_STORAGE_KEY);
      } catch {
        // Ignore storage deletion failures (e.g., restricted environments)
      }
    } else {
      persist();
    }
    return getSnapshot();
  }

  return {
    getHighestUnlockedLevel: () => highestUnlockedLevel,
    getCompletedLevels: () => [...completedSet].sort((a, b) => a - b),
    isGameCompleted: () => gameCompleted,
    isLevelUnlocked,
    isLevelCompleted,
    completeLevel,
    resetProgress,
    getSnapshot,
  };
}
