import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { createProgressionManager } from '../src/progression.js';

function createUnlockedLevel3Progression() {
  const progression = createProgressionManager({ storage: null });
  progression.completeLevel(1);
  progression.completeLevel(2);
  return progression;
}

function createLevel3Harness() {
  const targetListeners = new Map();
  let targetAddCount = 0;
  const target = {
    addEventListener(type, fn) {
      targetAddCount += 1;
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
    get addCount() {
      return targetAddCount;
    },
  };

  const canvasListeners = new Map();
  let canvasAddCount = 0;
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
    beginPath: () => calls.push(['beginPath']),
    closePath: () => calls.push(['closePath']),
    moveTo: (...args) => calls.push(['moveTo', ...args]),
    lineTo: (...args) => calls.push(['lineTo', ...args]),
    quadraticCurveTo: (...args) => calls.push(['quadraticCurveTo', ...args]),
    arc: (...args) => calls.push(['arc', ...args]),
    stroke: () => calls.push(['stroke']),
    fill: () => calls.push(['fill']),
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
      canvasAddCount += 1;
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
    get addCount() {
      return canvasAddCount;
    },
  };

  return { target, canvas, calls };
}

function selectAndRotate(target, canvas, reflector, keyCode, steps) {
  canvas.dispatch('mousedown', { button: 0, clientX: reflector.x, clientY: reflector.y });
  target.dispatch('mouseup', { button: 0 });
  const key = keyCode === 'KeyE' ? 'e' : 'q';
  for (let i = 0; i < steps; i += 1) {
    target.dispatch('keydown', { code: keyCode, key, repeat: false });
    target.dispatch('keyup', { code: keyCode, key });
  }
}

describe('Phase 12 – Level 3 ("The Broken Escapement") gameplay and integration', () => {
  it('1. gates optical path via escapement pallet and completes Level 3 when all 4 reflectors and escapement align', () => {
    const { target, canvas } = createLevel3Harness();
    const game = initGame(canvas, {
      target,
      levelId: 3,
      progression: createUnlockedLevel3Progression(),
    });

    const level = game.getActiveLevel();
    const [r1, r2, r3, r4] = level.reflectors;
    const [escapement] = level.escapements;
    const [receiver] = level.receivers;

    assert.equal(level.id, 3);
    assert.equal(escapement.state, 'entry-locked');
    assert.equal(receiver.illuminated, false);

    // Align all 4 reflectors first while escapement remains jammed ('entry-locked')
    selectAndRotate(target, canvas, r1, 'KeyE', 2); // 35 -> 45 deg
    selectAndRotate(target, canvas, r2, 'KeyE', 3); // 30 -> 45 deg (5 actions -> gravity LEFT)
    assert.equal(game.getGravityState().name, 'LEFT');

    selectAndRotate(target, canvas, r3, 'KeyQ', 2); // -35 -> -45 deg
    selectAndRotate(target, canvas, r4, 'KeyE', 3); // 30 -> 45 deg (10 actions -> gravity UP)
    assert.equal(game.getGravityState().name, 'UP');

    // Beam is still blocked by the jammed escapement pallet!
    assert.equal(game.getLastTrace().terminatedBy, 'occluder');
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    let completionCount = 0;
    game.onLevelComplete(() => {
      completionCount += 1;
    });

    // Click escapement hub to trip/release pallet -> counts as 11th action & opens optical path
    canvas.dispatch('mousedown', { button: 0, clientX: escapement.x, clientY: escapement.y });
    target.dispatch('mouseup', { button: 0 });

    assert.equal(escapement.state, 'exit-released');
    assert.equal(game.state.actions, 11);
    assert.equal(receiver.illuminated, true);
    assert.equal(game.getLastTrace().terminatedBy, 'receiver');
    assert.equal(game.state.status, 'completed');
    assert.equal(completionCount, 1);
    assert.equal(game.progression.isLevelUnlocked(4), true);

    // Additional clicks/rotations after completion do nothing
    canvas.dispatch('mousedown', { button: 0, clientX: escapement.x, clientY: escapement.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(escapement.state, 'exit-released');
    assert.equal(completionCount, 1);

    game.destroy();
  });

  it('2. transitions from Level 2 via NEXT LEVEL cleanly and resets escapement, gravity, and action counter without duplicate loops', () => {
    const { target, canvas } = createLevel3Harness();
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: createUnlockedLevel3Progression(),
    });

    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    // Solve Level 2 -> NEXT LEVEL loads Level 3
    const [l2r1, l2r2, l2r3] = game.getActiveLevel().reflectors;
    selectAndRotate(target, canvas, l2r1, 'KeyE', 3);
    selectAndRotate(target, canvas, l2r2, 'KeyE', 3);
    selectAndRotate(target, canvas, l2r3, 'KeyQ', 3);
    assert.equal(game.state.status, 'completed');

    const loaded = game.goToNextLevel();
    assert.equal(loaded?.id, 3);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');

    // Toggle escapement, rotate 1 reflector, click empty space safely, then resetLevel
    const esc = game.getActiveLevel().escapements[0];
    const r1 = game.getActiveLevel().reflectors[0];
    canvas.dispatch('mousedown', { button: 0, clientX: esc.x, clientY: esc.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(esc.state, 'exit-released');
    selectAndRotate(target, canvas, r1, 'KeyE', 1);

    canvas.dispatch('mousedown', { button: 0, clientX: 480, clientY: 324 });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector(), null);

    game.resetLevel();
    const afterReset = game.getActiveLevel();
    assert.equal(afterReset.id, 3);
    assert.equal(afterReset.escapements[0].state, 'entry-locked');
    assert.equal(afterReset.receivers[0].illuminated, false);
    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    game.destroy();
  });
});
