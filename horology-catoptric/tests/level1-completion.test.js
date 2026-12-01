import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';

function createCompletionHarness() {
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

function solveLevel1(target, canvas, game) {
  const [, r2] = game.getActiveLevel().reflectors;
  canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
  target.dispatch('mouseup', { button: 0 });

  for (let i = 0; i < 4; i += 1) {
    if (game.state.status === 'completed') {
      break;
    }
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
  }
}

describe('Level 1 completion detection, feedback, and restart (Phase 8)', () => {
  it('1 & 2. triggers completion when optical alignment illuminates the receiver, and not before', () => {
    const { target, canvas } = createCompletionHarness();
    const game = initGame(canvas, { target });
    const [, r2] = game.getActiveLevel().reflectors;

    // Select Reflector II and rotate 2 steps (still misaligned) -> not completed
    canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
    target.dispatch('mouseup', { button: 0 });

    for (let i = 0; i < 2; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.state.status, 'playing');
    assert.equal(game.getActiveLevel().receivers[0].illuminated, false);

    // Rotate into alignment -> receiver illuminated -> completed
    for (let i = 0; i < 2; i += 1) {
      if (game.state.status === 'completed') break;
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }
    assert.equal(game.getActiveLevel().receivers[0].illuminated, true);
    assert.equal(game.state.status, 'completed');

    game.destroy();
  });

  it('3 & 5. triggers completion only once and stops gameplay updates after completion', () => {
    const { target, canvas } = createCompletionHarness();
    const game = initGame(canvas, { target });

    let completionEvents = 0;
    game.onLevelComplete(() => {
      completionEvents += 1;
    });

    solveLevel1(target, canvas, game);
    assert.equal(completionEvents, 1);
    assert.equal(game.state.status, 'completed');

    const actionsAtWin = game.state.actions;
    const angleAtWin = game.getActiveLevel().reflectors[1].angle;

    // Repeated renders or inputs after completion must not re-trigger or mutate gameplay
    game.render(1.0);
    game.render(2.0);
    target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
    target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keyup', { code: 'Escape', key: 'Escape' });

    const [r1] = game.getActiveLevel().reflectors;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });

    assert.equal(completionEvents, 1);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.state.actions, actionsAtWin);
    assert.equal(game.getActiveLevel().reflectors[1].angle, angleAtWin);
    assert.equal(game.getSelectedReflector(), null);

    game.destroy();
  });

  it('4. renders Level 1 completion feedback onto the Canvas', () => {
    const { target, canvas, calls } = createCompletionHarness();
    const game = initGame(canvas, { target });

    solveLevel1(target, canvas, game);
    calls.length = 0;
    game.render(0.5);

    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());

    assert.ok(
      texts.some((t) => t.includes('LEVEL 1 COMPLETE')),
      'expected LEVEL 1 COMPLETE banner on Canvas'
    );

    game.destroy();
  });

  it('6, 7, 8, 9. restart resets Level 1 state, gravity, action counter, receiver, selection without duplicating listeners or RAF loops', () => {
    const { target, canvas } = createCompletionHarness();
    const game = initGame(canvas, { target });

    let rafCalls = 0;
    const mockRaf = () => {
      rafCalls += 1;
      return rafCalls;
    };
    game.start(mockRaf);
    const initialRafCount = rafCalls;
    const initialTargetListeners = target.addCount;
    const initialCanvasListeners = canvas.addCount;

    const initialAngle1 = game.getActiveLevel().reflectors[0].angle;
    const initialAngle2 = game.getActiveLevel().reflectors[1].angle;

    // Rotate Reflector 1 once, then solve via Reflector 2
    const [r1] = game.getActiveLevel().reflectors;
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });

    // Restore r1 back so Level 1 is solvable, then solve via r2 (total >= 5 actions -> gravity rotated!)
    target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
    target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    solveLevel1(target, canvas, game);

    assert.equal(game.state.status, 'completed');
    assert.ok(game.state.actions >= 5);
    assert.equal(game.state.gravityDirection, 1);

    // Trigger restart via keyboard R
    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    target.dispatch('keyup', { code: 'KeyR', key: 'r' });

    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(game.getActiveLevel().receivers[0].illuminated, false);
    assert.equal(game.getActiveLevel().reflectors[0].angle, initialAngle1);
    assert.equal(game.getActiveLevel().reflectors[1].angle, initialAngle2);

    // No duplicate listeners or duplicate animation loop starts
    assert.equal(target.addCount, initialTargetListeners);
    assert.equal(canvas.addCount, initialCanvasListeners);
    assert.equal(rafCalls, initialRafCount);

    // Verify Level 1 can be solved cleanly a second time after restart
    let secondCompletionCount = 0;
    game.onLevelComplete(() => {
      secondCompletionCount += 1;
    });
    solveLevel1(target, canvas, game);
    assert.equal(game.state.status, 'completed');
    assert.equal(secondCompletionCount, 1);

    game.destroy();
  });
});
