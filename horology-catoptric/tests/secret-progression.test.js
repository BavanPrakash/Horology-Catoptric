import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESSION_STORAGE_KEY,
  createProgressionManager,
} from '../src/progression.js';
import {
  SECRET_PROGRESSION_STORAGE_KEY,
  TOTAL_SECRET_CHAMBERS,
  createSecretProgressionManager,
} from '../src/secret-progression.js';

function createMemoryStorage(initialEntries = {}) {
  const store = new Map(Object.entries(initialEntries));
  let setCalls = 0;
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      setCalls += 1;
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    getSetCalls: () => setCalls,
    _store: store,
  };
}

describe('Secret Chambers independent progression manager', () => {
  it('starts in the locked initial state and exposes safe snapshot copies', () => {
    const storage = createMemoryStorage();
    const manager = createSecretProgressionManager({ storage });

    assert.equal(TOTAL_SECRET_CHAMBERS, 5);
    assert.equal(SECRET_PROGRESSION_STORAGE_KEY, 'horology-catoptric-secret-progression-v1');
    assert.equal(manager.isUnlocked(), false);

    const snapshot = manager.getSnapshot();
    assert.deepStrictEqual(snapshot, {
      unlocked: false,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });

    // Mutating returned snapshot must not affect internal state
    snapshot.completedChambers.push(99);
    snapshot.unlocked = true;
    assert.equal(manager.isUnlocked(), false);
    assert.deepStrictEqual(manager.getSnapshot(), {
      unlocked: false,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
  });

  it('unlocks idempotently without duplicate changes or redundant writes', () => {
    const storage = createMemoryStorage();
    const manager = createSecretProgressionManager({ storage });

    const firstUnlock = manager.unlockBonusAdventure();
    assert.equal(firstUnlock.unlocked, true);
    assert.equal(firstUnlock.newlyUnlocked, true);
    assert.equal(manager.isUnlocked(), true);
    assert.equal(storage.getSetCalls(), 1);

    const secondUnlock = manager.unlockBonusAdventure();
    assert.equal(secondUnlock.unlocked, true);
    assert.equal(secondUnlock.newlyUnlocked, false);
    assert.equal(storage.getSetCalls(), 1);
    assert.deepStrictEqual(secondUnlock.snapshot, {
      unlocked: true,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
  });

  it('prevents out-of-order completion and supports sequential completion across all 5 chambers', () => {
    const storage = createMemoryStorage();
    const manager = createSecretProgressionManager({ storage });

    // Cannot complete while locked
    const lockedAttempt = manager.completeChamber(1);
    assert.equal(lockedAttempt.changed, false);
    assert.deepStrictEqual(manager.getSnapshot().completedChambers, []);

    manager.unlockBonusAdventure();

    // Cannot skip ahead or pass invalid chamber IDs
    for (const badId of [2, 3, 5, 0, -1, 6, 1.5, '1', null]) {
      const res = manager.completeChamber(badId);
      assert.equal(res.changed, false);
    }
    assert.equal(manager.getHighestUnlockedChamber(), 1);
    assert.deepStrictEqual(manager.getCompletedChambers(), []);

    // Complete Chambers 1..4 sequentially
    for (let id = 1; id < TOTAL_SECRET_CHAMBERS; id += 1) {
      const res = manager.completeChamber(id);
      assert.equal(res.changed, true);
      assert.equal(res.completedChamber, id);
      assert.equal(res.newlyUnlockedChamber, id + 1);
      assert.equal(res.bonusCompleted, false);
      assert.equal(manager.isChamberCompleted(id), true);
      assert.equal(manager.isChamberUnlocked(id + 1), true);

      // Re-completing the same chamber is a no-op
      const repeat = manager.completeChamber(id);
      assert.equal(repeat.changed, false);
    }

    // Complete Chamber 5 -> marks bonusCompleted true
    const finalRes = manager.completeChamber(5);
    assert.equal(finalRes.changed, true);
    assert.equal(finalRes.completedChamber, 5);
    assert.equal(finalRes.newlyUnlockedChamber, null);
    assert.equal(finalRes.bonusCompleted, true);
    assert.deepStrictEqual(manager.getSnapshot(), {
      unlocked: true,
      highestUnlockedChamber: 5,
      completedChambers: [1, 2, 3, 4, 5],
      bonusCompleted: true,
    });
  });

  it('persists and restores valid progression across manager recreation', () => {
    const storage = createMemoryStorage();
    const first = createSecretProgressionManager({ storage });

    first.unlockBonusAdventure();
    first.completeChamber(1);
    first.completeChamber(2);

    const restored = createSecretProgressionManager({ storage });
    assert.equal(restored.isUnlocked(), true);
    assert.deepStrictEqual(restored.getSnapshot(), {
      unlocked: true,
      highestUnlockedChamber: 3,
      completedChambers: [1, 2],
      bonusCompleted: false,
    });
    assert.equal(restored.isChamberUnlocked(3), true);
    assert.equal(restored.isChamberUnlocked(4), false);

    // Finish remaining chambers on restored instance and reload again
    restored.completeChamber(3);
    restored.completeChamber(4);
    restored.completeChamber(5);

    const restoredCompleted = createSecretProgressionManager({ storage });
    assert.deepStrictEqual(restoredCompleted.getSnapshot(), {
      unlocked: true,
      highestUnlockedChamber: 5,
      completedChambers: [1, 2, 3, 4, 5],
      bonusCompleted: true,
    });
  });

  it('safely falls back to the locked initial state on missing, malformed, or tampered saved data', () => {
    const invalidPayloads = [
      '',
      'not-json',
      'null',
      '[]',
      '"string"',
      JSON.stringify({}),
      JSON.stringify({
        unlocked: 'true',
        highestUnlockedChamber: 1,
        completedChambers: [],
        bonusCompleted: false,
      }),
      JSON.stringify({
        unlocked: false,
        highestUnlockedChamber: 2,
        completedChambers: [1],
        bonusCompleted: false,
      }),
      JSON.stringify({
        unlocked: false,
        highestUnlockedChamber: 1,
        completedChambers: [],
        bonusCompleted: true,
      }),
      JSON.stringify({
        unlocked: true,
        highestUnlockedChamber: 3,
        completedChambers: [1, 3],
        bonusCompleted: false,
      }),
      JSON.stringify({
        unlocked: true,
        highestUnlockedChamber: 2,
        completedChambers: [1, 1],
        bonusCompleted: false,
      }),
      JSON.stringify({
        unlocked: true,
        highestUnlockedChamber: 4,
        completedChambers: [1],
        bonusCompleted: false,
      }),
      JSON.stringify({
        unlocked: true,
        highestUnlockedChamber: 2,
        completedChambers: [1],
        bonusCompleted: true,
      }),
      JSON.stringify({
        unlocked: true,
        highestUnlockedChamber: 6,
        completedChambers: [1, 2, 3, 4, 5],
        bonusCompleted: true,
      }),
    ];

    for (const raw of invalidPayloads) {
      const storage = createMemoryStorage({
        [SECRET_PROGRESSION_STORAGE_KEY]: raw,
      });
      const manager = createSecretProgressionManager({ storage });
      assert.deepStrictEqual(manager.getSnapshot(), {
        unlocked: false,
        highestUnlockedChamber: 1,
        completedChambers: [],
        bonusCompleted: false,
      });
    }
  });

  it('resets chamber progress to Chamber 1 while preserving unlocked status', () => {
    const storage = createMemoryStorage();
    const manager = createSecretProgressionManager({ storage });

    manager.unlockBonusAdventure();
    manager.completeChamber(1);
    manager.completeChamber(2);
    manager.completeChamber(3);
    manager.completeChamber(4);
    manager.completeChamber(5);

    const resetSnap = manager.resetChamberProgress();
    assert.deepStrictEqual(resetSnap, {
      unlocked: true,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
    assert.equal(manager.isUnlocked(), true);
    assert.equal(manager.isChamberUnlocked(1), true);
    assert.equal(manager.isChamberUnlocked(2), false);

    // Persisted unlock survives manager recreation
    const reloaded = createSecretProgressionManager({ storage });
    assert.deepStrictEqual(reloaded.getSnapshot(), {
      unlocked: true,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
  });

  it('clears all progression and re-locks the adventure on resetAll()', () => {
    const storage = createMemoryStorage();
    const manager = createSecretProgressionManager({ storage });

    manager.unlockBonusAdventure();
    manager.completeChamber(1);
    manager.completeChamber(2);

    const wiped = manager.resetAll();
    assert.deepStrictEqual(wiped, {
      unlocked: false,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
    assert.equal(manager.isUnlocked(), false);
    assert.equal(storage.getItem(SECRET_PROGRESSION_STORAGE_KEY), null);

    const reloaded = createSecretProgressionManager({ storage });
    assert.equal(reloaded.isUnlocked(), false);
    assert.deepStrictEqual(reloaded.getSnapshot(), {
      unlocked: false,
      highestUnlockedChamber: 1,
      completedChambers: [],
      bonusCompleted: false,
    });
  });

  it('keeps Main Adventure progression storage completely untouched across all operations', () => {
    const storage = createMemoryStorage();
    const main = createProgressionManager({ storage });
    main.completeLevel(1);
    main.completeLevel(2);
    const savedMainBefore = storage.getItem(PROGRESSION_STORAGE_KEY);
    const mainSnapBefore = main.getSnapshot();

    const secret = createSecretProgressionManager({ storage });
    secret.unlockBonusAdventure();
    secret.completeChamber(1);
    secret.completeChamber(2);
    secret.completeChamber(3);
    secret.resetChamberProgress();
    secret.resetAll();

    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), savedMainBefore);
    const mainAfter = createProgressionManager({ storage });
    assert.deepStrictEqual(mainAfter.getSnapshot(), mainSnapBefore);
  });
});
