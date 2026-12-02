export const ACHIEVEMENTS_STORAGE_KEY = 'horology-catoptric-achievements-v1';

export const ACHIEVEMENTS = Object.freeze([
  Object.freeze({
    id: 'first_steps',
    title: 'First Steps',
    description: 'Complete Level 1.',
    badge: 'I',
  }),
  Object.freeze({
    id: 'spring_master',
    title: 'Spring Master',
    description: 'Complete Level 2.',
    badge: 'II',
  }),
  Object.freeze({
    id: 'escapement_expert',
    title: 'Escapement Expert',
    description: 'Complete Level 3.',
    badge: 'III',
  }),
  Object.freeze({
    id: 'gravity_master',
    title: 'Gravity Master',
    description: 'Complete Level 4.',
    badge: 'IV',
  }),
  Object.freeze({
    id: 'horological_legend',
    title: 'Horological Legend',
    description: 'Complete Level 5.',
    badge: 'V',
  }),
  Object.freeze({
    id: 'light_bender',
    title: 'Light Bender',
    description: 'Successfully solve an optical puzzle.',
    badge: '☀',
  }),
  Object.freeze({
    id: 'gravity_survivor',
    title: 'Gravity Survivor',
    description: 'Experience all four gravity directions.',
    badge: '🧭',
  }),
  Object.freeze({
    id: 'perfect_journey',
    title: 'Perfect Journey',
    description: 'Complete all five levels.',
    badge: '★',
  }),
]);

const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((item) => [item.id, item]));

const LEVEL_ACHIEVEMENT_MAP = new Map([
  [1, 'first_steps'],
  [2, 'spring_master'],
  [3, 'escapement_expert'],
  [4, 'gravity_master'],
  [5, 'horological_legend'],
]);

function getSafeStorage(customStorage) {
  if (customStorage !== undefined) {
    return customStorage;
  }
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

function defaultStoredAchievements() {
  return {
    unlocked: {},
    visitedGravityDirections: [],
  };
}

function parseSavedAchievements(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return defaultStoredAchievements();
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultStoredAchievements();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaultStoredAchievements();
  }

  const unlocked = {};
  if (parsed.unlocked && typeof parsed.unlocked === 'object' && !Array.isArray(parsed.unlocked)) {
    for (const [id, meta] of Object.entries(parsed.unlocked)) {
      if (!ACHIEVEMENT_BY_ID.has(id) || !meta || typeof meta !== 'object') {
        continue;
      }
      const ts = Number(meta.unlockedAt);
      unlocked[id] = {
        unlockedAt: Number.isFinite(ts) && ts >= 0 ? ts : 0,
      };
    }
  }

  const visitedGravityDirections = [];
  if (Array.isArray(parsed.visitedGravityDirections)) {
    const seen = new Set();
    for (const dir of parsed.visitedGravityDirections) {
      if (Number.isInteger(dir) && dir >= 0 && dir <= 3 && !seen.has(dir)) {
        seen.add(dir);
        visitedGravityDirections.push(dir);
      }
    }
    visitedGravityDirections.sort((a, b) => a - b);
  }

  return { unlocked, visitedGravityDirections };
}

/**
 * Creates a persistent achievement manager backed by independent localStorage
 * storage so progression resets do not erase unlocked achievements.
 *
 * @param {{
 *   storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
 *   now?: () => number,
 * }} [options]
 */
export function createAchievementManager(options = {}) {
  const storage = getSafeStorage(options.storage);
  const now = options.now ?? (() => Date.now());

  const initial = parseSavedAchievements(
    storage && typeof storage.getItem === 'function'
      ? (() => {
          try {
            return storage.getItem(ACHIEVEMENTS_STORAGE_KEY);
          } catch {
            return null;
          }
        })()
      : null
  );

  const unlockedMap = new Map(Object.entries(initial.unlocked));
  const visitedDirections = new Set(initial.visitedGravityDirections);
  const unlockListeners = new Set();
  const changeListeners = new Set();

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      const serialized = {
        unlocked: Object.fromEntries(unlockedMap.entries()),
        visitedGravityDirections: [...visitedDirections].sort((a, b) => a - b),
      };
      storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(serialized));
    } catch {
      // Ignore storage quota or security restrictions gracefully
    }
  }

  function notifyChange() {
    const snap = getSnapshot();
    for (const listener of [...changeListeners]) {
      listener(snap);
    }
  }

  function notifyUnlock(achievement) {
    for (const listener of [...unlockListeners]) {
      listener(achievement, getSnapshot());
    }
  }

  function unlock(id, { silent = false } = {}) {
    const def = ACHIEVEMENT_BY_ID.get(id);
    if (!def || unlockedMap.has(id)) {
      return { unlocked: false, achievement: null };
    }

    const unlockedAt = now();
    unlockedMap.set(id, { unlockedAt });
    persist();

    const payload = { ...def, unlocked: true, unlockedAt };
    if (!silent) {
      notifyUnlock(payload);
    }
    notifyChange();
    return { unlocked: true, achievement: payload };
  }

  function recordLevelCompletion({
    levelId,
    illuminatedCount = 0,
    progressionSnapshot = null,
    silent = false,
  } = {}) {
    const newlyUnlocked = [];
    const levelAchId = LEVEL_ACHIEVEMENT_MAP.get(levelId);
    if (levelAchId) {
      const res = unlock(levelAchId, { silent });
      if (res.unlocked) newlyUnlocked.push(res.achievement);
    }

    if (illuminatedCount > 0 || levelAchId) {
      const optRes = unlock('light_bender', { silent });
      if (optRes.unlocked) newlyUnlocked.push(optRes.achievement);
    }

    const completedSet = new Set(progressionSnapshot?.completedLevels ?? []);
    const allFiveCompleted =
      Boolean(progressionSnapshot?.gameCompleted) ||
      [1, 2, 3, 4, 5].every(
        (id) => completedSet.has(id) || unlockedMap.has(LEVEL_ACHIEVEMENT_MAP.get(id))
      );

    if (allFiveCompleted) {
      const journeyRes = unlock('perfect_journey', { silent });
      if (journeyRes.unlocked) newlyUnlocked.push(journeyRes.achievement);
    }

    return newlyUnlocked;
  }

  function recordGravityDirection(direction, { silent = false } = {}) {
    if (!Number.isInteger(direction) || direction < 0 || direction > 3) {
      return { recorded: false, unlockedAchievement: null };
    }

    let changed = false;
    if (!visitedDirections.has(direction)) {
      visitedDirections.add(direction);
      changed = true;
      persist();
    }

    let unlockedAchievement = null;
    if (visitedDirections.size >= 4) {
      const res = unlock('gravity_survivor', { silent });
      if (res.unlocked) {
        unlockedAchievement = res.achievement;
      }
    }

    if (changed && !unlockedAchievement) {
      notifyChange();
    }

    return { recorded: changed, unlockedAchievement };
  }

  function syncFromProgression(progressionSnapshot) {
    if (!progressionSnapshot || !Array.isArray(progressionSnapshot.completedLevels)) {
      return [];
    }
    const synced = [];
    for (const levelId of progressionSnapshot.completedLevels) {
      synced.push(
        ...recordLevelCompletion({
          levelId,
          illuminatedCount: 1,
          progressionSnapshot,
          silent: true,
        })
      );
    }
    return synced;
  }

  function isUnlocked(id) {
    return unlockedMap.has(id);
  }

  function getAll() {
    return ACHIEVEMENTS.map((def) => {
      const meta = unlockedMap.get(def.id);
      return {
        ...def,
        unlocked: Boolean(meta),
        unlockedAt: meta ? meta.unlockedAt : null,
      };
    });
  }

  function getSnapshot() {
    const items = getAll();
    const unlockedCount = unlockedMap.size;
    return {
      totalCount: ACHIEVEMENTS.length,
      unlockedCount,
      unlockedIds: [...unlockedMap.keys()],
      visitedGravityDirections: [...visitedDirections].sort((a, b) => a - b),
      achievements: items,
    };
  }

  function onUnlock(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    unlockListeners.add(listener);
    return () => unlockListeners.delete(listener);
  }

  function onChange(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    changeListeners.add(listener);
    return () => changeListeners.delete(listener);
  }

  function destroy() {
    unlockListeners.clear();
    changeListeners.clear();
  }

  return {
    unlock,
    recordLevelCompletion,
    recordGravityDirection,
    syncFromProgression,
    isUnlocked,
    getUnlockedCount: () => unlockedMap.size,
    getTotalCount: () => ACHIEVEMENTS.length,
    getAll,
    getSnapshot,
    onUnlock,
    onChange,
    destroy,
  };
}
