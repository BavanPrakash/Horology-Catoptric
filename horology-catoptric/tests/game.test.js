import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, initGame } from '../game.js';
import { ADVENTURES, isValidAdventure, normalizeAdventure } from '../src/state.js';
import { computeGearAngle, createDecorativeGears } from '../src/gears.js';
import { createScene, renderEnvironment } from '../src/renderer.js';

function createMockCanvas({ width = 0, height = 0, hasContext = true } = {}) {
  const calls = [];
  const gradientStub = { addColorStop: () => {} };
  const ctx = hasContext
    ? {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        textBaseline: '',
        globalAlpha: 1,
        shadowColor: '',
        shadowBlur: 0,
        fillRect: (...args) => calls.push(['fillRect', ...args]),
        strokeRect: (...args) => calls.push(['strokeRect', ...args]),
        beginPath: () => calls.push(['beginPath']),
        closePath: () => calls.push(['closePath']),
        moveTo: (...args) => calls.push(['moveTo', ...args]),
        lineTo: (...args) => calls.push(['lineTo', ...args]),
        quadraticCurveTo: (...args) => calls.push(['quadraticCurveTo', ...args]),
        arc: (...args) => calls.push(['arc', ...args]),
        ellipse: (...args) => calls.push(['ellipse', ...args]),
        stroke: () => calls.push(['stroke']),
        fill: () => calls.push(['fill']),
        fillText: (...args) => calls.push(['fillText', ...args]),
        setLineDash: (...args) => calls.push(['setLineDash', ...args]),
        translate: (...args) => calls.push(['translate', ...args]),
        rotate: (...args) => calls.push(['rotate', ...args]),
        save: () => calls.push(['save']),
        restore: () => calls.push(['restore']),
        createRadialGradient: (...args) => {
          calls.push(['createRadialGradient', ...args]);
          return gradientStub;
        },
        createLinearGradient: (...args) => {
          calls.push(['createLinearGradient', ...args]);
          return gradientStub;
        },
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
  it('returns the required initial game state defaulting to Main Adventure', () => {
    const state = createInitialState();

    assert.deepStrictEqual(state, {
      adventure: 'main',
      currentLevel: 1,
      status: 'playing',
      actions: 0,
      gravityDirection: 0,
      reflectors: [],
      hazards: [],
      receivers: [],
    });
    assert.strictEqual(isValidAdventure(state.adventure), true);
  });

  it('supports independent Main and Secret adventure states without cross-contamination', () => {
    const mainState = createInitialState();
    const secretState = createInitialState({ adventure: ADVENTURES.SECRET });

    assert.strictEqual(mainState.adventure, 'main');
    assert.strictEqual(secretState.adventure, 'secret');
    assert.strictEqual(isValidAdventure(secretState.adventure), true);
    assert.notStrictEqual(mainState, secretState);
    assert.notStrictEqual(mainState.reflectors, secretState.reflectors);
    assert.notStrictEqual(mainState.hazards, secretState.hazards);
    assert.notStrictEqual(mainState.receivers, secretState.receivers);

    // Preserves all standard initial properties for Secret state as well
    assert.deepStrictEqual(secretState, {
      adventure: 'secret',
      currentLevel: 1,
      status: 'playing',
      actions: 0,
      gravityDirection: 0,
      reflectors: [],
      hazards: [],
      receivers: [],
    });

    // Mutating Secret state does not overwrite or alter Main state
    secretState.currentLevel = 4;
    secretState.actions = 12;
    secretState.reflectors.push({ id: 'secret-mirror-1' });

    assert.strictEqual(mainState.adventure, 'main');
    assert.strictEqual(mainState.currentLevel, 1);
    assert.strictEqual(mainState.actions, 0);
    assert.deepStrictEqual(mainState.reflectors, []);
  });

  it('normalizes invalid or missing adventure identifiers safely to Main Adventure', () => {
    assert.strictEqual(normalizeAdventure(undefined), 'main');
    assert.strictEqual(normalizeAdventure(null), 'main');
    assert.strictEqual(normalizeAdventure('unknown'), 'main');
    assert.strictEqual(normalizeAdventure(123), 'main');
    assert.strictEqual(normalizeAdventure('secret'), 'secret');
    assert.strictEqual(isValidAdventure('unknown'), false);

    const fallbackState = createInitialState({ adventure: 'invalid-mode' });
    assert.strictEqual(fallbackState.adventure, 'main');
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

  it('exposes render, start, and stop controls using requestAnimationFrame', () => {
    const canvas = createMockCanvas();
    const game = initGame(canvas);

    assert.equal(typeof game.render, 'function');
    assert.equal(typeof game.start, 'function');
    assert.equal(typeof game.stop, 'function');

    const scheduled = [];
    const cancelled = [];
    const mockRaf = (cb) => {
      scheduled.push(cb);
      return scheduled.length;
    };
    const mockCaf = (id) => {
      cancelled.push(id);
    };

    const initialCalls = canvas._calls.length;
    game.start(mockRaf, mockCaf);
    assert.equal(scheduled.length, 1);

    // Simulate one animation frame at 1000ms
    scheduled[0](1000);
    assert.ok(canvas._calls.length > initialCalls, 'expected animation tick to render a frame');
    assert.equal(scheduled.length, 2, 'expected next frame to be scheduled');

    game.stop(mockCaf);
    assert.deepStrictEqual(cancelled, [2]);
  });

  it('integrates InputManager, renders input feedback reticle, and cleans up on destroy', () => {
    const targetListeners = new Map();
    const fakeTarget = {
      addEventListener(type, fn) {
        if (!targetListeners.has(type)) targetListeners.set(type, new Set());
        targetListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        targetListeners.get(type)?.delete(fn);
      },
    };

    const canvas = createMockCanvas({ width: 960, height: 600 });
    const canvasListeners = new Map();
    canvas.addEventListener = (type, fn) => {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type).add(fn);
    };
    canvas.removeEventListener = (type, fn) => {
      canvasListeners.get(type)?.delete(fn);
    };
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 480, height: 300 });

    const game = initGame(canvas, { target: fakeTarget });
    assert.ok(game.input, 'expected initGame to expose input manager');

    // Simulate mouse move & left click on scaled canvas
    for (const fn of canvasListeners.get('mousemove')) {
      fn({ clientX: 240, clientY: 150 });
    }
    for (const fn of canvasListeners.get('mousedown')) {
      fn({ button: 0, clientX: 240, clientY: 150 });
    }

    assert.deepStrictEqual(game.input.getMouseState().lastClick.x, 480);
    assert.deepStrictEqual(game.input.getMouseState().lastClick.y, 300);

    const callsBefore = canvas._calls.length;
    game.render(0.1);
    assert.ok(canvas._calls.length > callsBefore);

    game.destroy();
    assert.equal(targetListeners.get('keydown').size, 0);
    assert.equal(canvasListeners.get('mousedown').size, 0);
  });
});

describe('decorative gears', () => {
  it('creates multiple pocketwatch gears with valid geometric descriptors', () => {
    const gears = createDecorativeGears(480, 300, 220);

    assert.ok(Array.isArray(gears), 'expected an array of gears');
    assert.ok(gears.length >= 4, 'expected at least 4 decorative gears');

    for (const gear of gears) {
      assert.equal(typeof gear.x, 'number');
      assert.equal(typeof gear.y, 'number');
      assert.ok(gear.radius > 0);
      assert.ok(Number.isInteger(gear.teeth) && gear.teeth >= 8);
      assert.equal(typeof gear.speed, 'number');
      assert.ok(gear.speed !== 0);
    }
  });

  it('computes deterministic rotation angles from gear speed and elapsed time', () => {
    const gear = { speed: 0.5, phase: Math.PI / 4 };
    const angleAtZero = computeGearAngle(gear, 0);
    const angleAtTwo = computeGearAngle(gear, 2);

    assert.ok(Math.abs(angleAtZero - Math.PI / 4) < 1e-9);
    assert.ok(Math.abs(angleAtTwo - (Math.PI / 4 + 1)) < 1e-9);
  });
});

describe('pocketwatch environment renderer', () => {
  it('creates a scene descriptor with watch geometry, gears, and dust motes', () => {
    const scene = createScene(960, 600);

    assert.equal(typeof scene.cx, 'number');
    assert.equal(typeof scene.cy, 'number');
    assert.ok(scene.outerRadius > scene.innerRadius);
    assert.ok(scene.innerRadius > 0);
    assert.ok(Array.isArray(scene.gears) && scene.gears.length >= 4);
    assert.ok(Array.isArray(scene.motes) && scene.motes.length >= 6);
  });

  it('renders pocketwatch casing, gears, sunlight glow, and title onto 2D context', () => {
    const canvas = createMockCanvas({ width: 960, height: 600 });
    const scene = createScene(960, 600);
    const state = createInitialState();

    renderEnvironment(canvas._ctx, 960, 600, state, 1.25, scene);

    const methodCounts = canvas._calls.reduce((acc, [name]) => {
      acc[name] = (acc[name] || 0) + 1;
      return acc;
    }, {});

    assert.ok((methodCounts.fillRect || 0) >= 1, 'expected backdrop fillRect');
    assert.ok((methodCounts.arc || 0) >= 10, 'expected concentric rings, gears, and glow arcs');
    assert.ok((methodCounts.createRadialGradient || 0) >= 2, 'expected sunlight and chamber gradients');
    assert.ok(
      canvas._calls.some(([name, text]) => name === 'fillText' && String(text).includes('HOROLOGY CATOPTRIC')),
      'expected HOROLOGY CATOPTRIC title inscription on canvas'
    );
  });

  it('renders cleanly across animation timestamps and custom canvas dimensions', () => {
    const canvas = createMockCanvas({ width: 800, height: 500 });
    const scene = createScene(800, 500);
    const state = createInitialState();

    assert.doesNotThrow(() => {
      renderEnvironment(canvas._ctx, 800, 500, state, 0, scene);
      renderEnvironment(canvas._ctx, 800, 500, state, 2.5, scene);
    });
  });

  it('traces and renders sunbeam paths, reflectors, reflection points, and illuminated receivers', () => {
    const canvas = createMockCanvas({ width: 960, height: 600 });
    const scene = createScene(960, 600);
    const state = createInitialState();

    assert.ok(scene.opticalDemo, 'expected scene.opticalDemo for Phase 4 optical showcase');
    assert.ok(scene.opticalDemo.reflectors.length >= 2);
    assert.ok(scene.opticalDemo.receivers.length >= 1);

    const trace = renderEnvironment(canvas._ctx, 960, 600, state, 0.5, scene);
    assert.ok(trace, 'expected renderEnvironment to return optical trace result');
    assert.ok(trace.reflectionCount >= 2, 'expected beam to reflect across optical mirrors');
    assert.ok(trace.illuminatedReceiverIds.length >= 1, 'expected solar receiver illumination');
  });

  it('displays gravity direction and action counter (X/5) on the Canvas', () => {
    const canvas = createMockCanvas({ width: 960, height: 600 });
    const scene = createScene(960, 600);
    const state = createInitialState();
    state.actions = 3;
    state.gravityDirection = 0;

    renderEnvironment(canvas._ctx, 960, 600, state, 0.5, scene);

    const texts = canvas._calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text));

    assert.ok(texts.some((t) => t.includes('DOWN')), 'expected gravity direction DOWN on canvas');
    assert.ok(texts.some((t) => t.includes('3/5')), 'expected action counter 3/5 on canvas');
  });
});
