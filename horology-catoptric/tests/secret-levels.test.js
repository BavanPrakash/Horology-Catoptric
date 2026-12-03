import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLevelManager } from '../src/levels/index.js';
import {
  SECRET_CHAMBER_IDS,
  createSecretLevelRegistry,
  getAllSecretChamberConfigs,
  getSecretChamberConfig,
  getSecretChamberIds,
  getSecretChamberMetadata,
  isValidSecretChamberId,
} from '../src/levels/secret-levels.js';
import { ADVENTURES } from '../src/state.js';
import {
  LEVEL_TIME_LIMITS_SECONDS,
  SECRET_CHAMBER_TIME_LIMITS_SECONDS,
  createTimerConfig,
  getAdventureTimeLimits,
  getLevelTimeLimitSeconds,
} from '../src/timer.js';

const EXPECTED_SECRET_CHAMBERS = [
  { id: 1, name: 'The Forgotten Sanctuary', seconds: 150, formatted: '02:30' },
  { id: 2, name: 'The Crystal Abyss', seconds: 180, formatted: '03:00' },
  { id: 3, name: 'The Forgotten Oracle', seconds: 210, formatted: '03:30' },
  { id: 4, name: 'The Void Chamber', seconds: 240, formatted: '04:00' },
  { id: 5, name: 'The Eternal Sanctum', seconds: 270, formatted: '04:30' },
];

describe('Secret Chambers level registry & independent timer foundation', () => {
  it('registers all five Secret Chambers sequentially with unique IDs and exact names', () => {
    const registry = createSecretLevelRegistry();
    const all = getAllSecretChamberConfigs();
    const viaRegistry = registry.getAllChambers();

    assert.equal(all.length, 5);
    assert.equal(viaRegistry.length, 5);
    assert.deepStrictEqual([...SECRET_CHAMBER_IDS], [1, 2, 3, 4, 5]);
    assert.deepStrictEqual(getSecretChamberIds(), [1, 2, 3, 4, 5]);
    assert.deepStrictEqual(registry.getSupportedChamberIds(), [1, 2, 3, 4, 5]);

    const seenIds = new Set();
    for (let idx = 0; idx < EXPECTED_SECRET_CHAMBERS.length; idx += 1) {
      const expected = EXPECTED_SECRET_CHAMBERS[idx];
      const chamber = all[idx];
      const direct = getSecretChamberConfig(expected.id);

      assert.equal(chamber.id, expected.id);
      assert.equal(direct.id, expected.id);
      assert.equal(seenIds.has(chamber.id), false);
      seenIds.add(chamber.id);

      assert.equal(chamber.name, expected.name);
      assert.equal(chamber.adventure, ADVENTURES.SECRET);
      assert.equal(typeof chamber.difficulty, 'string');
      assert.ok(chamber.difficulty.length > 0);
      assert.ok(chamber.canvas && chamber.canvas.width === 960 && chamber.canvas.height === 600);
      assert.ok(chamber.chamber && typeof chamber.chamber.innerRadius === 'number');
      assert.ok(chamber.sunSource && typeof chamber.sunSource.x === 'number');
      assert.ok(Array.isArray(chamber.reflectors));
      assert.ok(Array.isArray(chamber.receivers));
      assert.ok(Array.isArray(chamber.obstacles));
      assert.ok(Array.isArray(chamber.decorativeObjects));
    }
  });

  it('rejects invalid Secret Chamber IDs safely across validators, metadata, and getters', () => {
    const registry = createSecretLevelRegistry();
    const invalidIds = [0, -1, 6, 1.5, '1', null, undefined, NaN, {}];

    for (const badId of invalidIds) {
      assert.equal(isValidSecretChamberId(badId), false);
      assert.equal(registry.isValidChamberId(badId), false);
      assert.equal(getSecretChamberMetadata(badId), null);
      assert.equal(registry.getChamberMetadata(badId), null);
      assert.throws(() => getSecretChamberConfig(badId), RangeError);
      assert.throws(() => registry.getChamberConfig(badId), RangeError);
    }

    for (const validId of [1, 2, 3, 4, 5]) {
      assert.equal(isValidSecretChamberId(validId), true);
      assert.ok(getSecretChamberMetadata(validId));
    }
  });

  it('leaves the Main Adventure level registry completely unchanged', () => {
    const mainManager = createLevelManager();
    assert.deepStrictEqual(mainManager.getSupportedLevelIds(), [1, 2, 3, 4, 5]);

    const expectedMainNames = [
      'The First Reflection',
      'The Slipping Mainspring',
      'The Broken Escapement',
      'The Gravity Clock',
      'The Horological Masterpiece',
    ];

    for (let id = 1; id <= 5; id += 1) {
      const mainLevel = mainManager.loadLevel(id);
      assert.equal(mainLevel.id, id);
      assert.equal(mainLevel.name, expectedMainNames[id - 1]);
      assert.notEqual(mainLevel.adventure, ADVENTURES.SECRET);
    }

    // Mutating or querying Secret Chambers does not affect Main Adventure
    const secret1 = getSecretChamberConfig(1);
    secret1.name = 'Mutated Secret';
    assert.equal(mainManager.loadLevel(1).name, 'The First Reflection');
  });

  it('configures Secret Chambers timer durations independently while preserving Main Adventure timers', () => {
    // Main Adventure timers unchanged
    assert.deepStrictEqual(LEVEL_TIME_LIMITS_SECONDS, {
      1: 120,
      2: 180,
      3: 240,
      4: 300,
      5: 360,
    });
    assert.deepStrictEqual(SECRET_CHAMBER_TIME_LIMITS_SECONDS, {
      1: 150,
      2: 180,
      3: 210,
      4: 240,
      5: 270,
    });
    assert.strictEqual(getAdventureTimeLimits('main'), LEVEL_TIME_LIMITS_SECONDS);
    assert.strictEqual(getAdventureTimeLimits('secret'), SECRET_CHAMBER_TIME_LIMITS_SECONDS);

    for (const [id, mainSec] of Object.entries(LEVEL_TIME_LIMITS_SECONDS)) {
      const numId = Number(id);
      assert.equal(getLevelTimeLimitSeconds(numId), mainSec);
      assert.equal(getLevelTimeLimitSeconds(numId, ADVENTURES.MAIN), mainSec);
    }

    for (const expected of EXPECTED_SECRET_CHAMBERS) {
      assert.equal(getLevelTimeLimitSeconds(expected.id, ADVENTURES.SECRET), expected.seconds);

      const secretTimer = createTimerConfig({
        adventure: ADVENTURES.SECRET,
        chamberId: expected.id,
      });
      assert.deepStrictEqual(secretTimer, {
        adventure: 'secret',
        chamberId: expected.id,
        timeLimitSeconds: expected.seconds,
        formatted: expected.formatted,
        lowThresholdSeconds: 30,
        criticalThresholdSeconds: 10,
      });

      const chamber = getSecretChamberConfig(expected.id);
      assert.equal(chamber.timeLimitSeconds, expected.seconds);
      assert.deepStrictEqual(chamber.timer, secretTimer);

      const mainTimer = createTimerConfig({
        adventure: ADVENTURES.MAIN,
        chamberId: expected.id,
      });
      assert.equal(mainTimer.adventure, 'main');
      assert.equal(mainTimer.chamberId, expected.id);
      assert.equal(mainTimer.timeLimitSeconds, LEVEL_TIME_LIMITS_SECONDS[expected.id]);
    }
  });

  it('prevents callers from mutating internal registry data via returned configurations', () => {
    const first = getSecretChamberConfig(1);
    const initialReflectorCount = first.reflectors.length;
    const initialReceiverCount = first.receivers.length;
    const initialObstacleCount = first.obstacles.length;
    const initialDecoCount = first.decorativeObjects.length;
    const idsCopy = getSecretChamberIds();

    first.name = 'Corrupted Chamber';
    first.adventure = 'main';
    first.difficulty = 'Broken';
    first.timeLimitSeconds = 9999;
    first.timer.timeLimitSeconds = 9999;
    first.timer.adventure = 'main';
    first.canvas.width = 1;
    first.chamber.innerRadius = 1;
    first.sunSource.x = -500;
    first.reflectors[0].angle = 999;
    first.reflectors.push({ id: 'injected' });
    first.receivers[0].illuminated = true;
    first.receivers.push({ id: 'injected' });
    first.obstacles.push({ id: 'injected' });
    first.decorativeObjects.push({ id: 'injected' });
    idsCopy.push(99);

    const fresh = getSecretChamberConfig(1);
    assert.equal(fresh.name, 'The Forgotten Sanctuary');
    assert.equal(fresh.adventure, 'secret');
    assert.equal(fresh.difficulty, 'Initiate');
    assert.equal(fresh.timeLimitSeconds, 150);
    assert.equal(fresh.timer.timeLimitSeconds, 150);
    assert.equal(fresh.timer.adventure, 'secret');
    assert.equal(fresh.canvas.width, 960);
    assert.notEqual(fresh.chamber.innerRadius, 1);
    assert.notEqual(fresh.sunSource.x, -500);
    assert.equal(fresh.reflectors.length, initialReflectorCount);
    assert.notEqual(fresh.reflectors[0].angle, 999);
    assert.equal(fresh.receivers.length, initialReceiverCount);
    assert.equal(fresh.receivers[0].illuminated, false);
    assert.equal(fresh.obstacles.length, initialObstacleCount);
    assert.equal(fresh.decorativeObjects.length, initialDecoCount);
    assert.deepStrictEqual(getSecretChamberIds(), [1, 2, 3, 4, 5]);
  });
});
