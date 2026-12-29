import { describe, expect, it } from 'vitest';
import { SaveManager } from '@/core/SaveManager.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('SaveManager campaign mastery summary', () => {
  it('tracks best moves/times and awards progressive mastery ranks', () => {
    const save = new SaveManager(createMemoryStorage());

    expect(save.getCampaignSummary(3)).toEqual({
      cleared: 0,
      total: 3,
      totalMoves: 0,
      totalTime: 0,
      rank: 'Apprentice Watchmaker',
    });

    save.recordCompletion('level-1', 10, 20.5);
    save.recordCompletion('level-1', 6, 18.2); // better score replaces moves
    save.recordCompletion('level-2', 4, 15.0);
    expect(save.getCampaignSummary(3).rank).toBe('Chronometer Artisan');
    expect(save.getCampaignSummary(3).totalMoves).toBe(10);

    save.recordCompletion('level-3', 5, 12.0);
    const full = save.getCampaignSummary(3);
    expect(full.cleared).toBe(3);
    expect(full.rank).toBe('Master Horologist');
    expect(full.totalMoves).toBe(15);
    expect(full.totalTime).toBeCloseTo(45.2, 1);
  });
});
