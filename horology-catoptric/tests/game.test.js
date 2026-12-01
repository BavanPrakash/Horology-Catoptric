import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, initGame } from '../game.js';

function createMockCanvas({ width = 0, height = 0, hasContext = true } = {}) {
  const calls = [];
  const ctx = hasContext
    ? {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        textBaseline: '',
        fillRect: (...args) => calls.push(['fillRect', ...args]),
        beginPath: () => calls.push(['beginPath']),
        arc: (...args) => calls.push(['arc', ...args]),
        stroke: () => calls.push(['stroke']),
        fill: () => calls.push(['fill']),
        fillText: (...args) => calls.push(['fillText', ...args]),
        save: () => calls.push(['save']),
        restore: () => calls.push(['restore']),
      }
    : null;

  return {
    width,
    height,
    getContext(type) {
      return type === '2d' ? ctx : null;
    },
    _ctx: ctx,
    _calls: calls,
  };
}

describe('createInitialState', () => {
  it('returns the required Phase 1 initial game state', () => {
    const state = createInitialState();

    assert.deepStrictEqual(state, {
      currentLevel: 1,
      status: 'playing',
      actions: 0,
      gravityDirection: 0,
      reflectors: [],
      hazards: [],
      receivers: [],
    });
  });

  it('returns fresh state and array instances on every call', () => {
    const first = createInitialState();
    const second = createInitialState();

    assert.notStrictEqual(first, second);
    assert.notStrictEqual(first.reflectors, second.reflectors);
    assert.notStrictEqual(first.hazards, second.hazards);
    assert.notStrictEqual(first.receivers, second.receivers);

    first.reflectors.push({ id: 'test' });
    assert.deepStrictEqual(second.reflectors, []);
  });
});

describe('initGame', () => {
  it('initializes canvas dimensions, context, initial state, and draws initial frame', () => {
    const canvas = createMockCanvas();
    const game = initGame(canvas);

    assert.strictEqual(game.canvas, canvas);
    assert.strictEqual(game.ctx, canvas._ctx);
    assert.strictEqual(canvas.width, 960);
    assert.strictEqual(canvas.height, 600);
    assert.deepStrictEqual(game.state, createInitialState());
    assert.ok(
      canvas._calls.some(([method]) => method === 'fillRect'),
      'expected initGame to render at least a background fillRect call'
    );
  });

  it('preserves existing positive canvas dimensions', () => {
    const canvas = createMockCanvas({ width: 800, height: 450 });
    initGame(canvas);

    assert.strictEqual(canvas.width, 800);
    assert.strictEqual(canvas.height, 450);
  });

  it('throws when canvas is missing or 2D context is unavailable', () => {
    assert.throws(() => initGame(null), /canvas/i);
    assert.throws(() => initGame(createMockCanvas({ hasContext: false })), /2d/i);
  });
});
