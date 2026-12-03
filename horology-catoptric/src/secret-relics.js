import { DARK_FANTASY_THEME } from './config.js';

export const RELICS_STORAGE_KEY = 'horology-catoptric-secret-relics-v1';
export const TOTAL_SECRET_RELICS = 5;

export const HIDDEN_ENDING_STORY = Object.freeze({
  title: 'THE CHRONICLE OF THE ASTRAL PENDULUM',
  subtitle: 'All Five Ancient Relics Awakened',
  story:
    'Long before the first brass pocketwatch ticked above, the Watchmakers of the Astral Pendulum carved five subterranean sanctums to cradle a fallen star. Using the Heart of the Ancients and the Shattered Moon Crystal, they bent starlight across crystal mirrors; the Blind Seer surrendered her Lost Eye to seal the Rune Gate, while the Voidbound Sigil held collapsing gravity in check around the Eternal Flame. By gathering all five relics, you have mended the forgotten history of time and light beneath Horology Catoptric.',
});

export const SECRET_RELIC_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: 'heart-of-the-ancients',
    chamberId: 1,
    chamberName: 'The Forgotten Sanctuary',
    name: 'Heart of the Ancients',
    symbol: '♥',
    color: DARK_FANTASY_THEME.arcaneBlue,
    x: 334,
    y: 328,
    hitRadius: 24,
    lore: 'Before brass wheels ever turned above, the First Watchmakers carved a living stone core to bind stray starlight—until its pulse split into five sealed sanctums.',
  }),
  Object.freeze({
    id: 'shattered-moon-crystal',
    chamberId: 2,
    chamberName: 'The Crystal Abyss',
    name: 'Shattered Moon Crystal',
    symbol: '◈',
    color: DARK_FANTASY_THEME.crystalAmethyst,
    x: 628,
    y: 300,
    hitRadius: 24,
    lore: 'When the Great Prism fractured in the cavern below, its fallen amethyst shards drank moonlight and learned to bend beams around time itself.',
  }),
  Object.freeze({
    id: 'oracles-lost-eye',
    chamberId: 3,
    chamberName: 'The Forgotten Oracle',
    name: "Oracle's Lost Eye",
    symbol: '◉',
    color: DARK_FANTASY_THEME.arcaneViolet,
    x: 352,
    y: 418,
    hitRadius: 24,
    lore: 'The Blind Seer sacrificed her luminous eye to lock the Rune Gate, foreseeing that only one who commands both light and gravity could unseal it.',
  }),
  Object.freeze({
    id: 'voidbound-sigil',
    chamberId: 4,
    chamberName: 'The Void Chamber',
    name: 'Voidbound Sigil',
    symbol: '✦',
    color: DARK_FANTASY_THEME.crystalSapphire,
    x: 626,
    y: 322,
    hitRadius: 24,
    lore: 'Gravity fractured inside this vault as the Order bound a tearing rift; their final rune ring still hums in the dark to keep the abyss asleep.',
  }),
  Object.freeze({
    id: 'eternal-flame',
    chamberId: 5,
    chamberName: 'The Eternal Sanctum',
    name: 'Eternal Flame',
    symbol: '❖',
    color: DARK_FANTASY_THEME.runeCore,
    x: 624,
    y: 292,
    hitRadius: 24,
    lore: 'The undying ember of the First Meridian—it remembers why the pocketwatch was sealed and awaits the bearer of all five forgotten truths.',
  }),
]);

const RELIC_BY_ID = new Map(SECRET_RELIC_DEFINITIONS.map((r) => [r.id, r]));
const RELIC_BY_CHAMBER = new Map(SECRET_RELIC_DEFINITIONS.map((r) => [r.chamberId, r]));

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

function defaultRelicState() {
  return {
    collectedIds: [],
    hiddenEndingUnlocked: false,
  };
}

function parseSavedRelics(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return defaultRelicState();
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultRelicState();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return defaultRelicState();
  }

  if (!Array.isArray(parsed.collectedIds)) {
    return defaultRelicState();
  }

  const uniqueValid = [];
  const seen = new Set();
  for (const id of parsed.collectedIds) {
    if (typeof id === 'string' && RELIC_BY_ID.has(id) && !seen.has(id)) {
      seen.add(id);
      uniqueValid.push(id);
    }
  }

  // Sort consistently according to canonical chamber order
  uniqueValid.sort((a, b) => RELIC_BY_ID.get(a).chamberId - RELIC_BY_ID.get(b).chamberId);

  const allCollected = uniqueValid.length === TOTAL_SECRET_RELICS;
  if (typeof parsed.hiddenEndingUnlocked === 'boolean' && parsed.hiddenEndingUnlocked && !allCollected) {
    return {
      collectedIds: uniqueValid,
      hiddenEndingUnlocked: false,
    };
  }

  return {
    collectedIds: uniqueValid,
    hiddenEndingUnlocked: allCollected,
  };
}

/**
 * Returns a fresh placement descriptor for the chamber's hidden relic,
 * without exposing full lore in level config objects.
 *
 * @param {number} chamberId
 */
export function getSecretChamberRelicConfig(chamberId) {
  const def = RELIC_BY_CHAMBER.get(chamberId);
  if (!def) {
    return null;
  }
  return {
    id: def.id,
    chamberId: def.chamberId,
    name: def.name,
    symbol: def.symbol,
    color: def.color,
    x: def.x,
    y: def.y,
    hitRadius: def.hitRadius,
  };
}

/**
 * Checks whether canvas world coordinates (x, y) hit the given chamber relic.
 *
 * @param {ReturnType<typeof getSecretChamberRelicConfig>} relic
 * @param {number} x
 * @param {number} y
 */
export function isPointInRelic(relic, x, y) {
  if (!relic || !Number.isFinite(x) || !Number.isFinite(y)) {
    return false;
  }
  const dx = x - relic.x;
  const dy = y - relic.y;
  const radius = Number.isFinite(relic.hitRadius) && relic.hitRadius > 0 ? relic.hitRadius : 24;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Creates an independent persistent relic collection manager for Secret Chambers.
 * Kept isolated from Main Adventure progression, Secret Chamber progression, and achievements.
 *
 * @param {{ storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null }} [options]
 */
export function createSecretRelicManager(options = {}) {
  const storage = getSafeStorage(options.storage);

  let initial = defaultRelicState();
  if (storage && typeof storage.getItem === 'function') {
    try {
      initial = parseSavedRelics(storage.getItem(RELICS_STORAGE_KEY));
    } catch {
      initial = defaultRelicState();
    }
  }

  const collectedSet = new Set(initial.collectedIds);
  let hiddenEndingUnlocked = initial.hiddenEndingUnlocked;
  const collectListeners = new Set();
  const changeListeners = new Set();
  const endingListeners = new Set();

  function formatRelicForView(def) {
    const collected = collectedSet.has(def.id);
    return {
      id: def.id,
      chamberId: def.chamberId,
      chamberName: def.chamberName,
      name: def.name,
      symbol: def.symbol,
      color: def.color,
      x: def.x,
      y: def.y,
      hitRadius: def.hitRadius,
      collected,
      lore: collected ? def.lore : null,
    };
  }

  function getOrderedCollectedIds() {
    return SECRET_RELIC_DEFINITIONS.filter((def) => collectedSet.has(def.id)).map((def) => def.id);
  }

  function persist() {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      storage.setItem(
        RELICS_STORAGE_KEY,
        JSON.stringify({
          collectedIds: getOrderedCollectedIds(),
          hiddenEndingUnlocked,
        })
      );
    } catch {
      // Ignore storage quota / security errors gracefully
    }
  }

  function getAllRelics() {
    return SECRET_RELIC_DEFINITIONS.map(formatRelicForView);
  }

  function getRelicById(relicId) {
    const def = RELIC_BY_ID.get(relicId);
    return def ? formatRelicForView(def) : null;
  }

  function getRelicForChamber(chamberId) {
    const def = RELIC_BY_CHAMBER.get(chamberId);
    return def ? formatRelicForView(def) : null;
  }

  function isRelicCollected(relicId) {
    return typeof relicId === 'string' && collectedSet.has(relicId);
  }

  function isChamberRelicCollected(chamberId) {
    const def = RELIC_BY_CHAMBER.get(chamberId);
    return Boolean(def && collectedSet.has(def.id));
  }

  function getProgress() {
    const collectedCount = collectedSet.size;
    return {
      collectedCount,
      totalCount: TOTAL_SECRET_RELICS,
      ratioText: `${collectedCount}/${TOTAL_SECRET_RELICS}`,
      allCollected: collectedCount === TOTAL_SECRET_RELICS,
    };
  }

  function getHiddenEndingLore() {
    if (!hiddenEndingUnlocked) {
      return null;
    }
    return {
      unlocked: true,
      title: HIDDEN_ENDING_STORY.title,
      subtitle: HIDDEN_ENDING_STORY.subtitle,
      story: HIDDEN_ENDING_STORY.story,
      fragments: SECRET_RELIC_DEFINITIONS.map((def) => ({
        id: def.id,
        chamberId: def.chamberId,
        chamberName: def.chamberName,
        name: def.name,
        symbol: def.symbol,
        lore: def.lore,
      })),
    };
  }

  function getSnapshot() {
    const progress = getProgress();
    return {
      collectedIds: getOrderedCollectedIds(),
      collectedCount: progress.collectedCount,
      totalCount: progress.totalCount,
      ratioText: progress.ratioText,
      hiddenEndingUnlocked,
      relics: getAllRelics(),
    };
  }

  function notifyChange() {
    const snap = getSnapshot();
    for (const listener of [...changeListeners]) {
      listener(snap);
    }
  }

  function collectRelic(relicId) {
    const def = RELIC_BY_ID.get(relicId);
    if (!def) {
      return {
        collected: false,
        newlyCollected: false,
        relic: null,
        hiddenEndingUnlocked,
        hiddenEndingNewlyUnlocked: false,
        snapshot: getSnapshot(),
      };
    }

    if (collectedSet.has(def.id)) {
      return {
        collected: true,
        newlyCollected: false,
        relic: formatRelicForView(def),
        hiddenEndingUnlocked,
        hiddenEndingNewlyUnlocked: false,
        snapshot: getSnapshot(),
      };
    }

    collectedSet.add(def.id);
    const wasEndingUnlocked = hiddenEndingUnlocked;
    if (collectedSet.size >= TOTAL_SECRET_RELICS) {
      hiddenEndingUnlocked = true;
    }
    const hiddenEndingNewlyUnlocked = !wasEndingUnlocked && hiddenEndingUnlocked;

    persist();

    const relicView = formatRelicForView(def);
    const snap = getSnapshot();
    const payload = {
      collected: true,
      newlyCollected: true,
      relic: relicView,
      progress: getProgress(),
      hiddenEndingUnlocked,
      hiddenEndingNewlyUnlocked,
      snapshot: snap,
    };

    for (const listener of [...collectListeners]) {
      listener(payload);
    }
    if (hiddenEndingNewlyUnlocked) {
      const endingLore = getHiddenEndingLore();
      for (const listener of [...endingListeners]) {
        listener(endingLore);
      }
    }
    notifyChange();

    return payload;
  }

  function onCollect(listener) {
    if (typeof listener !== 'function') return () => {};
    collectListeners.add(listener);
    return () => collectListeners.delete(listener);
  }

  function onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    changeListeners.add(listener);
    return () => changeListeners.delete(listener);
  }

  function onHiddenEndingUnlock(listener) {
    if (typeof listener !== 'function') return () => {};
    endingListeners.add(listener);
    return () => endingListeners.delete(listener);
  }

  function destroy() {
    collectListeners.clear();
    changeListeners.clear();
    endingListeners.clear();
  }

  return {
    getAllRelics,
    getRelicById,
    getRelicForChamber,
    isRelicCollected,
    isChamberRelicCollected,
    collectRelic,
    getProgress,
    isHiddenEndingUnlocked: () => hiddenEndingUnlocked,
    getHiddenEndingLore,
    getSnapshot,
    onCollect,
    onChange,
    onHiddenEndingUnlock,
    destroy,
  };
}
