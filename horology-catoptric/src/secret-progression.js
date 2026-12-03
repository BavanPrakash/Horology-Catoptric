export const TOTAL_SECRET_CHAMBERS = 5;
export const SECRET_PROGRESSION_STORAGE_KEY = 'horology-catoptric-secret-progression-v1';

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

function defaultSecretProgress() {
  return {
    unlocked: false,
    highestUnlockedChamber: 1,
    completedChambers: [],
    bonusCompleted: false,
  };
}

/**
 * Parses and strictly validates persisted Secret Chambers progression JSON.
 * Falls back to the locked initial state on any missing, malformed, or tampered data.
 *
 * @param {string | null} raw
 */
function parseSavedSecretProgress(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return defaultSecretProgress();
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultSecretProgress();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaultSecretProgress();
  }

  const { unlocked, highestUnlockedChamber, completedChambers, bonusCompleted } = parsed;

  if (typeof unlocked !== 'boolean' || typeof bonusCompleted !== 'boolean') {
    return defaultSecretProgress();
  }

  if (
    !Number.isInteger(highestUnlockedChamber) ||
    highestUnlockedChamber < 1 ||
    highestUnlockedChamber > TOTAL_SECRET_CHAMBERS
  ) {
    return defaultSecretProgress();
  }

  if (!Array.isArray(completedChambers)) {
    return defaultSecretProgress();
  }

  const sortedUnique = [...new Set(completedChambers)].sort((a, b) => a - b);
  if (
    sortedUnique.length !== completedChambers.length ||
    sortedUnique.length > TOTAL_SECRET_CHAMBERS
  ) {
    return defaultSecretProgress();
  }

  // Enforce strict contiguous completion [1, 2, ..., k]
  for (let i = 0; i < sortedUnique.length; i += 1) {
    if (!Number.isInteger(sortedUnique[i]) || sortedUnique[i] !== i + 1) {
      return defaultSecretProgress();
    }
  }

  if (!unlocked) {
    if (sortedUnique.length > 0 || highestUnlockedChamber !== 1 || bonusCompleted) {
      return defaultSecretProgress();
    }
    return defaultSecretProgress();
  }

  const expectedHighest = Math.min(TOTAL_SECRET_CHAMBERS, sortedUnique.length + 1);
  if (highestUnlockedChamber !== expectedHighest) {
    return defaultSecretProgress();
  }

  const expectedBonusCompleted = sortedUnique.length === TOTAL_SECRET_CHAMBERS;
  if (bonusCompleted !== expectedBonusCompleted) {
    return defaultSecretProgress();
  }

  return {
    unlocked: true,
    highestUnlockedChamber,
    completedChambers: sortedUnique,
    bonusCompleted: expectedBonusCompleted,
  };
}

/**
 * Creates an independent sequential progression manager for the 5 Secret Chambers
 * with isolated localStorage persistence.
 *
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null }} [options]
 */
export function createSecretProgressionManager(options = {}) {
  const storage = options.storage !== undefined ? options.storage : getSafeLocalStorage();

  let initialState = defaultSecretProgress();
  if (storage && typeof storage.getItem === 'function') {
    try {
      initialState = parseSavedSecretProgress(
        storage.getItem(SECRET_PROGRESSION_STORAGE_KEY)
      );
    } catch {
      initialState = defaultSecretProgress();
    }
  }

  let unlocked = initialState.unlocked;
  let highestUnlockedChamber = initialState.highestUnlockedChamber;
  const completedSet = new Set(initialState.completedChambers);
  let bonusCompleted = initialState.bonusCompleted;

  function getSnapshot() {
    return {
      unlocked,
      highestUnlockedChamber,
      completedChambers: [...completedSet].sort((a, b) => a - b),
      bonusCompleted,
    };
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      storage.setItem(SECRET_PROGRESSION_STORAGE_KEY, JSON.stringify(getSnapshot()));
    } catch {
      // Ignore storage quota / security errors gracefully
    }
  }

  function clearPersisted() {
    if (typeof storage?.removeItem === 'function') {
      try {
        storage.removeItem(SECRET_PROGRESSION_STORAGE_KEY);
      } catch {
        // Ignore storage deletion failures (e.g., restricted environments)
      }
    } else {
      persist();
    }
  }

  function isUnlocked() {
    return unlocked;
  }

  function isChamberUnlocked(chamberId) {
    return (
      unlocked &&
      Number.isInteger(chamberId) &&
      chamberId >= 1 &&
      chamberId <= TOTAL_SECRET_CHAMBERS &&
      chamberId <= highestUnlockedChamber
    );
  }

  function isChamberCompleted(chamberId) {
    return Number.isInteger(chamberId) && completedSet.has(chamberId);
  }

  function unlockBonusAdventure() {
    if (unlocked) {
      return {
        unlocked: true,
        newlyUnlocked: false,
        snapshot: getSnapshot(),
      };
    }

    unlocked = true;
    persist();

    return {
      unlocked: true,
      newlyUnlocked: true,
      snapshot: getSnapshot(),
    };
  }

  function completeChamber(chamberId) {
    if (!isChamberUnlocked(chamberId) || completedSet.has(chamberId)) {
      return {
        changed: false,
        completedChamber: chamberId,
        newlyUnlockedChamber: null,
        bonusCompleted,
        snapshot: getSnapshot(),
      };
    }

    completedSet.add(chamberId);

    let newlyUnlockedChamber = null;
    if (chamberId < TOTAL_SECRET_CHAMBERS) {
      const nextChamber = chamberId + 1;
      if (nextChamber > highestUnlockedChamber) {
        highestUnlockedChamber = nextChamber;
        newlyUnlockedChamber = nextChamber;
      }
    } else {
      bonusCompleted = true;
    }

    persist();

    return {
      changed: true,
      completedChamber: chamberId,
      newlyUnlockedChamber,
      bonusCompleted,
      snapshot: getSnapshot(),
    };
  }

  function resetChamberProgress() {
    highestUnlockedChamber = 1;
    completedSet.clear();
    bonusCompleted = false;

    if (unlocked) {
      persist();
    } else {
      clearPersisted();
    }

    return getSnapshot();
  }

  function resetAll() {
    unlocked = false;
    highestUnlockedChamber = 1;
    completedSet.clear();
    bonusCompleted = false;
    clearPersisted();
    return getSnapshot();
  }

  return {
    isUnlocked,
    unlockBonusAdventure,
    completeChamber,
    getSnapshot,
    resetChamberProgress,
    resetAll,
    isChamberUnlocked,
    isChamberCompleted,
    getHighestUnlockedChamber: () => highestUnlockedChamber,
    getCompletedChambers: () => [...completedSet].sort((a, b) => a - b),
    isBonusCompleted: () => bonusCompleted,
  };
}
