import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clientToCanvasCoords, createInputManager } from '../src/input.js';

function createFakeEventTarget() {
  const listeners = new Map();
  const addCalls = [];
  const removeCalls = [];

  return {
    addEventListener(type, handler) {
      addCalls.push([type, handler]);
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      removeCalls.push([type, handler]);
      listeners.get(type)?.delete(handler);
    },
    dispatch(type, event = {}) {
      const payload = {
        preventDefault() {
          payload.defaultPrevented = true;
        },
        defaultPrevented: false,
        ...event,
      };
      for (const handler of listeners.get(type) ?? []) {
        handler(payload);
      }
      return payload;
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
    _addCalls: addCalls,
    _removeCalls: removeCalls,
  };
}

function createFakeCanvas({
  width = 960,
  height = 600,
  rect = { left: 0, top: 0, width: 960, height: 600 },
} = {}) {
  const target = createFakeEventTarget();
  return {
    ...target,
    width,
    height,
    getBoundingClientRect() {
      return rect;
    },
  };
}

describe('clientToCanvasCoords', () => {
  it('converts scaled and offset client coordinates into logical canvas coordinates', () => {
    const canvas = createFakeCanvas({
      width: 960,
      height: 600,
      rect: { left: 100, top: 50, width: 480, height: 300 },
    });

    const coords = clientToCanvasCoords(canvas, 340, 200);
    assert.deepStrictEqual(coords, { x: 480, y: 300 });
  });

  it('handles zero-sized bounding rects safely without NaN', () => {
    const canvas = createFakeCanvas({
      width: 960,
      height: 600,
      rect: { left: 10, top: 20, width: 0, height: 0 },
    });

    const coords = clientToCanvasCoords(canvas, 50, 80);
    assert.deepStrictEqual(coords, { x: 0, y: 0 });
  });
});

describe('createInputManager - keyboard controls', () => {
  it('registers keyboard listeners and tracks key press and release for A/D, Arrow keys, Space, Escape, and R', () => {
    const target = createFakeEventTarget();
    const canvas = createFakeCanvas();
    const manager = createInputManager({ target, canvas });

    assert.ok(target.listenerCount('keydown') >= 1);
    assert.ok(target.listenerCount('keyup') >= 1);

    target.dispatch('keydown', { code: 'KeyA', key: 'a', repeat: false });
    assert.equal(manager.isKeyPressed('KeyA'), true);
    assert.deepStrictEqual(manager.getDirectionalInput(), { x: -1, y: 0 });

    target.dispatch('keyup', { code: 'KeyA', key: 'a' });
    assert.equal(manager.isKeyPressed('KeyA'), false);
    assert.deepStrictEqual(manager.getDirectionalInput(), { x: 0, y: 0 });

    target.dispatch('keydown', { code: 'ArrowRight', key: 'ArrowRight', repeat: false });
    target.dispatch('keydown', { code: 'ArrowUp', key: 'ArrowUp', repeat: false });
    assert.deepStrictEqual(manager.getDirectionalInput(), { x: 1, y: -1 });

    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    assert.equal(manager.isKeyPressed('Space'), true);
    assert.equal(manager.isKeyPressed('Escape'), true);
    assert.equal(manager.isKeyPressed('KeyR'), true);

    target.dispatch('blur');
    assert.deepStrictEqual(manager.getPressedKeys(), []);
    manager.destroy();
  });

  it('prevents unwanted repeated key events and emits action requests once per press', () => {
    const target = createFakeEventTarget();
    const canvas = createFakeCanvas();
    const manager = createInputManager({ target, canvas });

    const events = [];
    manager.on('interact', (payload) => events.push(['interact', payload]));
    manager.on('pause', (payload) => events.push(['pause', payload]));
    manager.on('restart', (payload) => events.push(['restart', payload]));
    manager.on('reflector:rotate', (payload) => events.push(['reflector:rotate', payload]));

    // Initial press + OS auto-repeat + duplicate keydown while held
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: true });
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });

    assert.equal(events.length, 1);
    assert.equal(events[0][0], 'interact');

    // Release and press again -> fires a second time
    target.dispatch('keyup', { code: 'Space', key: ' ' });
    target.dispatch('keydown', { code: 'Space', key: ' ', repeat: false });
    assert.equal(events.length, 2);

    // Pause, restart, and future reflector rotation requests
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keydown', { code: 'KeyR', key: 'r', repeat: false });
    target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });

    assert.equal(events[2][0], 'pause');
    assert.equal(events[3][0], 'restart');
    assert.deepStrictEqual(events[4], ['reflector:rotate', { direction: -1, code: 'KeyQ' }]);
    assert.deepStrictEqual(events[5], ['reflector:rotate', { direction: 1, code: 'KeyE' }]);

    manager.destroy();
  });
});

describe('createInputManager - mouse controls and cleanup', () => {
  it('tracks mouse movement, left-click position, and reflector selection requests with scaled canvas coords', () => {
    const target = createFakeEventTarget();
    const canvas = createFakeCanvas({
      width: 960,
      height: 600,
      rect: { left: 50, top: 25, width: 480, height: 300 },
    });
    const manager = createInputManager({ target, canvas });

    const selections = [];
    manager.on('reflector:select', (payload) => selections.push(payload));

    // Mouse move inside scaled canvas
    canvas.dispatch('mousemove', { clientX: 290, clientY: 175 });
    let mouse = manager.getMouseState();
    assert.equal(mouse.x, 480);
    assert.equal(mouse.y, 300);
    assert.equal(mouse.inside, true);
    assert.equal(mouse.moved, true);

    // Right click should NOT trigger left-click selection
    canvas.dispatch('mousedown', { button: 2, clientX: 290, clientY: 175 });
    assert.equal(selections.length, 0);
    assert.equal(manager.getMouseState().isDown, false);

    // Left click triggers selection request with converted canvas coords
    canvas.dispatch('mousedown', { button: 0, clientX: 170, clientY: 100 });
    mouse = manager.getMouseState();
    assert.equal(mouse.isDown, true);
    assert.equal(mouse.lastClick.x, 240);
    assert.equal(mouse.lastClick.y, 150);
    assert.equal(selections.length, 1);
    assert.deepStrictEqual(selections[0], { x: 240, y: 150 });

    target.dispatch('mouseup', { button: 0 });
    assert.equal(manager.getMouseState().isDown, false);

    canvas.dispatch('mouseleave');
    assert.equal(manager.getMouseState().inside, false);

    manager.destroy();
  });

  it('removes all registered event listeners on destroy to avoid memory leaks', () => {
    const target = createFakeEventTarget();
    const canvas = createFakeCanvas();
    const manager = createInputManager({ target, canvas });

    const targetAdded = target._addCalls.length;
    const canvasAdded = canvas._addCalls.length;
    assert.ok(targetAdded > 0);
    assert.ok(canvasAdded > 0);

    manager.destroy();

    assert.equal(target._removeCalls.length, targetAdded);
    assert.equal(canvas._removeCalls.length, canvasAdded);
    assert.equal(target.listenerCount('keydown'), 0);
    assert.equal(target.listenerCount('keyup'), 0);
    assert.equal(target.listenerCount('blur'), 0);
    assert.equal(target.listenerCount('mouseup'), 0);
    assert.equal(canvas.listenerCount('mousemove'), 0);
    assert.equal(canvas.listenerCount('mousedown'), 0);
    assert.equal(canvas.listenerCount('mouseleave'), 0);

    // Idempotent second destroy call
    assert.doesNotThrow(() => manager.destroy());
  });
});
