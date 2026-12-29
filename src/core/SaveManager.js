const STORAGE_KEY = 'horology-catoptric:save:v1';

/**
 * Persistence wrapper for level progress and player settings with safe fallback.
 */
export class SaveManager {
  /**
   * @param {Storage} [storage]
   */
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
  }

  /**
   * @returns {{ completedLevels: Record<string, { bestMoves: number }>, muted: boolean }}
   */
  load() {
    const fallback = { completedLevels: {}, muted: false };
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        completedLevels: parsed.completedLevels ?? {},
        muted: Boolean(parsed.muted),
      };
    } catch {
      return fallback;
    }
  }

  /**
   * @param {{ completedLevels: Record<string, { bestMoves: number }>, muted: boolean }} data
   */
  save(data) {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota or privacy-mode storage errors.
    }
  }

  /**
   * @param {string} levelId
   * @param {number} moves
   * @param {number} [elapsedSeconds]
   */
  recordCompletion(levelId, moves, elapsedSeconds = 0) {
    const state = this.load();
    const prev = state.completedLevels[levelId];
    const time = Math.round(elapsedSeconds * 10) / 10;
    if (!prev || moves < prev.bestMoves || (moves === prev.bestMoves && time < (prev.bestTime ?? Infinity))) {
      state.completedLevels[levelId] = {
        bestMoves: Math.min(moves, prev?.bestMoves ?? moves),
        bestTime: prev?.bestTime !== undefined ? Math.min(time, prev.bestTime) : time,
      };
      this.save(state);
    }
  }

  /**
   * Compute aggregate mastery stats across all cleared chambers.
   * @param {number} totalLevels
   * @returns {{ cleared: number, total: number, totalMoves: number, totalTime: number, rank: string }}
   */
  getCampaignSummary(totalLevels) {
    const state = this.load();
    const entries = Object.values(state.completedLevels ?? {});
    const cleared = entries.length;
    const totalMoves = entries.reduce((acc, e) => acc + (e.bestMoves ?? 0), 0);
    const totalTime = entries.reduce((acc, e) => acc + (e.bestTime ?? 0), 0);
    const ratio = totalLevels > 0 ? cleared / totalLevels : 0;
    const rank =
      ratio >= 1
        ? 'Master Horologist'
        : ratio >= 0.6
          ? 'Chronometer Artisan'
          : 'Apprentice Watchmaker';
    return { cleared, total: totalLevels, totalMoves, totalTime, rank };
  }
}
