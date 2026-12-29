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
   */
  recordCompletion(levelId, moves) {
    const state = this.load();
    const prev = state.completedLevels[levelId];
    if (!prev || moves < prev.bestMoves) {
      state.completedLevels[levelId] = { bestMoves: moves };
      this.save(state);
    }
  }
}
