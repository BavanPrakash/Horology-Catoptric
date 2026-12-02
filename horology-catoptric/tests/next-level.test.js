import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { createLevelManager } from '../src/levels/index.js';
import { createProgressionManager } from '../src/progression.js';
import { createSunSource } from '../src/light.js';
import { createReflector } from '../src/reflectors.js';
import { createReceiver } from '../src/receivers.js';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

function createSimpleTestLevel(id, name, difficulty) {
  return () => ({
    id,
    name,
    difficulty,
    canvas: { width: 960, height: 600 },
    chamber: { cx: 480, cy: 324, outerRadius: 246, innerRadius: 209.1 },
    sunSource: createSunSource({
      x: 340,
      y: 280,
      direction: { x: 1, y: 0 },
      maxLength: 900,
      maxReflections: 6,
    }),
    reflectors: [
      createReflector({
        id: `l${id}-r1`,
        x: 460,
        y: 280,
        angle: Math.PI / 6, // needs +3 CW to hit receiver below at (460, 380)
        length: 60,
      }),
    ],
    receivers: [
      createReceiver({
        id: `l${id}-rec1`,
        x: 460,
        y: 380,
        radius: 22,
      }),
    ],
    obstacles: [],
    decorativeObjects: [],
  });
}

function createHarness() {
  const targetListeners = new Map();
  const target = {
    addEventListener(type, fn) {
      if (!targetListeners.has(type)) targetListeners.set(type, new Set());
      targetListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      targetListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(targetListeners.get(type) ?? [])]) {
        fn({ preventDefault() {}, ...event });
      }
    },
  };

  const canvasListeners = new Map();
  const gradientStub = { addColorStop: () => {} };
  const calls = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineCap: '',
    lineJoin: '',
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: (...args) => calls.push(['strokeRect', ...args]),
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    stroke: () => {},
    fill: () => {},
    fillText: (...args) => calls.push(['fillText', ...args]),
    setLineDash: () => {},
    translate: () => {},
    rotate: () => {},
    save: () => {},
    restore: () => {},
    createRadialGradient: () => gradientStub,
    createLinearGradient: () => gradientStub,
  };

  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    addEventListener(type, fn) {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      canvasListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(canvasListeners.get(type) ?? [])]) {
        fn(event);
      }
    },
  };

  return { target, canvas, calls };
}

function solveLevel1(target, canvas, game) {
  const [, r2] = game.getActiveLevel().reflectors;
  canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
  target.dispatch('mouseup', { button: 0 });
  for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
  }
}

function solveLevel2(target, canvas, game) {
  const [r1, r2, r3] = game.getActiveLevel().reflectors;
  const rot = (m, code, key, n) => {
    canvas.dispatch('mousedown', { button: 0, clientX: m.x, clientY: m.y });
    target.dispatch('mouseup', { button: 0 });
    for (let i = 0; i < n; i += 1) {
      target.dispatch('keydown', { code, key, repeat: false });
      target.dispatch('keyup', { code, key });
    }
  };
  rot(r1, 'KeyE', 'e', 3);
  rot(r2, 'KeyE', 'e', 3);
  rot(r3, 'KeyQ', 'q', 3);
}

function solveSimpleTestLevel(target, canvas, game) {
  const [r1] = game.getActiveLevel().reflectors;
  canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
  target.dispatch('mouseup', { button: 0 });
  for (let i = 0; i < 3 && game.state.status === 'playing'; i += 1) {
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
  }
}

describe('Next Level Button & Sequential Progression UI (Phase 11+)', () => {
  it('1 & 2. hides NEXT LEVEL during normal gameplay and shows it after completion', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, { target, storage: createMemoryStorage() });

    const initialUi = game.getNextLevelUiState();
    assert.equal(initialUi.visible, false);
    assert.equal(initialUi.showNextButton, false);
    assert.equal(initialUi.showGameCompleted, false);

    solveLevel1(target, canvas, game);
    assert.equal(game.state.status, 'completed');

    const completedUi = game.getNextLevelUiState();
    assert.equal(completedUi.visible, true);
    assert.equal(completedUi.showNextButton, true);
    assert.equal(completedUi.showGameCompleted, false);
    assert.equal(completedUi.nextLevel, 2);
    assert.equal(completedUi.buttonText, 'NEXT LEVEL');
    assert.match(completedUi.nextLabel, /Level 2/);

    game.destroy();
  });

  it('3, 8, 9, 10, 11. loads Level 2 cleanly on NEXT LEVEL click, guards locked levels, and prevents duplicate loads', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const levelManager = createLevelManager();
    let loadCallCount = 0;
    const origLoad = levelManager.loadLevel;
    levelManager.loadLevel = (id) => {
      loadCallCount += 1;
      return origLoad(id);
    };

    const game = initGame(canvas, { target, storage, levelManager });
    loadCallCount = 0; // reset after initial Level 1 load

    // 8. Cannot use goToNextLevel before completion while Level 2 is locked
    assert.equal(game.goToNextLevel(), null);
    assert.equal(loadCallCount, 0);
    assert.equal(game.getActiveLevel().id, 1);

    // Complete Level 1
    solveLevel1(target, canvas, game);
    assert.equal(game.state.status, 'completed');

    // 3 & 9. Repeated calls only load Level 2 strictly once
    const loaded2 = game.goToNextLevel();
    const duplicate1 = game.goToNextLevel();
    const duplicate2 = game.goToNextLevel();

    assert.equal(loaded2?.id, 2);
    assert.equal(duplicate1, null);
    assert.equal(duplicate2, null);
    assert.equal(loadCallCount, 1);

    // 10. Level 2 starts with clean initial gameplay state and completion UI hidden
    assert.equal(game.getActiveLevel().id, 2);
    assert.equal(game.getActiveLevel().name, 'The Slipping Mainspring');
    assert.equal(game.getActiveLevel().difficulty, 'Intermediate');
    assert.equal(game.state.currentLevel, 2);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(game.getActiveLevel().receivers[0].illuminated, false);
    assert.equal(game.getNextLevelUiState().visible, false);

    // 11. Restarting Level 2 preserves unlocked Level 2 progression
    game.resetLevel();
    assert.equal(game.progression.isLevelUnlocked(2), true);
    assert.equal(game.state.status, 'playing');

    game.destroy();
  });

  it('4, 5, 6, 7. advances sequentially 2->3->4->5 and shows GAME COMPLETED with no NEXT LEVEL button on Level 5', () => {
    const storage = createMemoryStorage();
    const { target, canvas, calls } = createHarness();
    const testManager = createLevelManager(
      new Map([
        [1, createLevel1Config],
        [2, createLevel2Config],
        [3, createSimpleTestLevel(3, 'Chamber Three', 'Intermediate')],
        [4, createSimpleTestLevel(4, 'Chamber Four', 'Advanced')],
        [5, createSimpleTestLevel(5, 'Final Escapement', 'Master')],
      ])
    );

    const game = initGame(canvas, { target, storage, levelManager: testManager });

    // 1 -> 2
    solveLevel1(target, canvas, game);
    assert.equal(game.getNextLevelUiState().nextLevel, 2);
    assert.equal(game.goToNextLevel()?.id, 2);

    // 2 -> 3
    solveLevel2(target, canvas, game);
    assert.equal(game.getNextLevelUiState().nextLevel, 3);
    assert.equal(game.goToNextLevel()?.id, 3);
    assert.equal(game.state.actions, 0);

    // 3 -> 4
    solveSimpleTestLevel(target, canvas, game);
    assert.equal(game.getNextLevelUiState().nextLevel, 4);
    assert.equal(game.goToNextLevel()?.id, 4);
    assert.equal(game.state.actions, 0);

    // 4 -> 5
    solveSimpleTestLevel(target, canvas, game);
    assert.equal(game.getNextLevelUiState().nextLevel, 5);
    assert.equal(game.goToNextLevel()?.id, 5);
    assert.equal(game.state.actions, 0);

    // 5 -> GAME COMPLETED, no NEXT LEVEL button
    calls.length = 0;
    solveSimpleTestLevel(target, canvas, game);
    const finalUi = game.getNextLevelUiState();
    assert.equal(finalUi.visible, true);
    assert.equal(finalUi.showNextButton, false);
    assert.equal(finalUi.showGameCompleted, true);
    assert.equal(finalUi.nextLevel, null);
    assert.equal(finalUi.gameCompletedText, 'GAME COMPLETED');
    assert.equal(game.goToNextLevel(), null);
    assert.equal(game.progression.isGameCompleted(), true);

    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('GAME COMPLETED')));

    game.destroy();
  });
});
