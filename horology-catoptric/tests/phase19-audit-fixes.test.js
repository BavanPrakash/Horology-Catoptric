import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { computeOpticalTrace, createScene, renderEnvironment } from '../src/renderer.js';

function createTestHarness() {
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
    drawImage: (...args) => calls.push(['drawImage', ...args]),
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

describe('Phase 19 audit fixes – modal guards & render optimization', () => {
  it('blocks gameplay updates, mirror selection/rotation, and R restart while modal is open', () => {
    const { target, canvas } = createTestHarness();
    let modalOpen = true;
    const game = initGame(canvas, {
      target,
      levelId: 2,
      progression: {
        isLevelUnlocked: () => true,
        isLevelCompleted: () => false,
        completeLevel: () => ({ unlocked: [], newlyUnlockedLevel: null }),
        getHighestUnlockedLevel: () => 2,
        getSnapshot: () => ({ highestUnlockedLevel: 2, completedLevels: [1], gameCompleted: false }),
        resetProgress: () => {},
      },
      canPause: () => !modalOpen,
      canInteract: () => !modalOpen,
    });

    const [r1] = game.getActiveLevel().reflectors;
    const initialAngle = r1.angle;
    const [hazard] = game.getActiveLevel().hazards;
    const initialHazardX = hazard.x;

    // Physics update should pause cleanly behind open modal
    game.update(0.25);
    assert.equal(hazard.x, initialHazardX);

    // Clicking mirror, Space, KeyE, Escape, KeyR must do nothing while modalOpen
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector(), null);

    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    target.dispatch('keyup', { code: 'Space', key: ' ' });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keyup', { code: 'Escape', key: 'Escape' });
    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    target.dispatch('keyup', { code: 'KeyR', key: 'r' });

    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(r1.angle, initialAngle);

    // Close modal -> inputs & updates resume immediately
    modalOpen = false;
    game.update(0.25);
    assert.notEqual(hazard.x, initialHazardX);

    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector()?.id, r1.id);

    game.destroy();
  });

  it('renders only a single frame during level completion transition (no double renderFrame)', () => {
    const { target, canvas, calls } = createTestHarness();
    const game = initGame(canvas, { target });
    const [, r2] = game.getActiveLevel().reflectors;

    canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
    target.dispatch('mouseup', { button: 0 });

    // Step until one action away from solving Level 1
    for (let i = 0; i < 2; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.state.status, 'playing');

    // Measure fillRect count for one normal frame vs winning frame
    calls.length = 0;
    game.render(0.5);
    const normalCompletionTexts = calls.filter(([m]) => m === 'fillText').length;
    const normalBackdropRects = calls.filter(([m, x, y, w, h]) => m === 'fillRect' && x === 0 && y === 0 && w === 960 && h === 600).length;
    assert.equal(normalBackdropRects, 1);

    calls.length = 0;
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });

    assert.equal(game.state.status, 'completed');
    const winBackdropRects = calls.filter(([m, x, y, w, h]) => m === 'fillRect' && x === 0 && y === 0 && w === 960 && h === 600).length;
    const winTexts = calls.filter(([m, t]) => m === 'fillText' && String(t).includes('LEVEL 1 COMPLETE')).length;
    assert.equal(winBackdropRects, 1, 'expected exactly one render pass on winning action');
    assert.equal(winTexts, 1, 'expected completion overlay drawn on that single pass');
    assert.ok(normalCompletionTexts > 0);

    game.destroy();
  });

  it('supports precomputedOptical reuse in renderEnvironment without redundant tracing', () => {
    const { canvas } = createTestHarness();
    const ctx = canvas.getContext('2d');
    const scene = createScene(960, 600);
    const state = { status: 'playing', reflectors: [], receivers: [], escapements: [], hazards: [] };
    const optical = computeOpticalTrace(state, scene, null);
    const trace = renderEnvironment(ctx, 960, 600, state, 0, scene, null, null, null, null, optical);
    assert.strictEqual(trace, optical.trace);
  });
});
