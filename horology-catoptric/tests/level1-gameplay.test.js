import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { createReflector, findReflectorAtPoint, rotateReflector } from '../src/reflectors.js';

function createGameplayHarness() {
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

describe('Level 1 gameplay - reflector selection and rotation', () => {
  it('1, 2, 3. selects first reflector, second reflector, or empty space safely', () => {
    const { target, canvas } = createGameplayHarness();
    const game = initGame(canvas, { target });
    const level = game.getActiveLevel();
    const [r1, r2] = level.reflectors;

    assert.equal(game.getSelectedReflector(), null);

    // 1. Click first reflector
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector()?.id, r1.id);

    // 2. Click second reflector
    canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector()?.id, r2.id);

    // 3. Click empty space safely clears selection without throwing
    canvas.dispatch('mousedown', { button: 0, clientX: 480, clientY: 324 });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.getSelectedReflector(), null);

    // Selection clicks must not count as actions
    assert.equal(game.state.actions, 0);

    game.destroy();
  });

  it('4 & 5. rotates selected reflector with keyboard controls and ignores rotation when none is selected', () => {
    const { target, canvas } = createGameplayHarness();
    const game = initGame(canvas, { target });
    const [r1] = game.getActiveLevel().reflectors;
    const initialAngle = r1.angle;

    // 5. No reflector selected -> rotation ignored
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    assert.equal(r1.angle, initialAngle);
    assert.equal(game.state.actions, 0);

    // 4. Select Reflector 1 and rotate clockwise (KeyE) and counter-clockwise (KeyQ)
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });

    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    assert.ok(r1.angle > initialAngle);

    const steppedAngle = r1.angle;
    target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
    target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    assert.ok(Math.abs(r1.angle - initialAngle) < 1e-9);
    assert.notEqual(steppedAngle, r1.angle);

    game.destroy();
  });

  it('6. keeps reflector angles clamped within valid minAngle and maxAngle limits', () => {
    const mirror = createReflector({
      id: 'bounded',
      x: 400,
      y: 300,
      angle: Math.PI / 2 - 0.05,
      minAngle: -Math.PI / 2,
      maxAngle: Math.PI / 2,
    });

    const hitLimit = rotateReflector(mirror, 0.2);
    assert.equal(hitLimit.rotated, true);
    assert.equal(mirror.angle, Math.PI / 2);

    // Rotating further past maxAngle does nothing
    const beyondLimit = rotateReflector(mirror, 0.2);
    assert.equal(beyondLimit.rotated, false);
    assert.equal(mirror.angle, Math.PI / 2);

    // Direct helper findReflectorAtPoint check
    assert.equal(findReflectorAtPoint([mirror], 400, 300)?.id, 'bounded');
    assert.equal(findReflectorAtPoint([mirror], 10, 10), null);
  });
});

describe('Level 1 gameplay - sunbeam recalculation, receiver illumination, and gravity', () => {
  it('7, 8, 9. recalculates sunbeam on rotation and illuminates receiver only when optical path hits it', () => {
    const { target, canvas } = createGameplayHarness();
    const game = initGame(canvas, { target });
    const level = game.getActiveLevel();
    const [, r2] = level.reflectors;
    const [receiver] = level.receivers;

    // 9. Initially Reflector II is misaligned, so receiver is inactive
    assert.equal(receiver.illuminated, false);
    assert.deepStrictEqual(game.getLastTrace().illuminatedReceiverIds, []);

    // Select Reflector II and rotate clockwise 4 steps (-15 deg -> +5 deg) to aim into receiver
    canvas.dispatch('mousedown', { button: 0, clientX: r2.x, clientY: r2.y });
    target.dispatch('mouseup', { button: 0 });

    for (let i = 0; i < 4; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }

    // 7 & 8. Sunbeam recalculated and receiver is now illuminated
    assert.equal(receiver.illuminated, true);
    assert.deepStrictEqual(game.getLastTrace().illuminatedReceiverIds, [receiver.id]);

    // Rotate away again -> receiver returns to inactive appearance
    for (let i = 0; i < 3; i += 1) {
      target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
      target.dispatch('keyup', { code: 'KeyQ', key: 'q' });
    }
    assert.equal(receiver.illuminated, false);
    assert.deepStrictEqual(game.getLastTrace().illuminatedReceiverIds, []);

    game.destroy();
  });

  it('10, 11, 12. counts valid reflector rotations, ignores invalid interactions, and rotates gravity on the 5th action', () => {
    const { target, canvas } = createGameplayHarness();
    const game = initGame(canvas, { target });
    const [r1] = game.getActiveLevel().reflectors;

    // 11. Invalid interactions: mousemove, empty click, selection click, key repeat, no-selection rotate
    canvas.dispatch('mousemove', { clientX: r1.x, clientY: r1.y });
    canvas.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
    target.dispatch('mouseup', { button: 0 });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });

    // Select Reflector I (selection click must NOT count)
    canvas.dispatch('mousedown', { button: 0, clientX: r1.x, clientY: r1.y });
    target.dispatch('mouseup', { button: 0 });
    assert.equal(game.state.actions, 0);

    // 10. Rotate 4 times (including ignored repeat) -> actions = 4, gravity still DOWN (0)
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: true });
    target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    for (let i = 0; i < 3; i += 1) {
      target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
      target.dispatch('keyup', { code: 'KeyE', key: 'e' });
    }

    assert.equal(game.state.actions, 4);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getGravityState().name, 'DOWN');

    // 12. 5th valid reflector adjustment rotates gravity clockwise to LEFT (1)
    target.dispatch('keydown', { code: 'KeyQ', key: 'q', repeat: false });
    target.dispatch('keyup', { code: 'KeyQ', key: 'q' });

    assert.equal(game.state.actions, 5);
    assert.equal(game.state.gravityDirection, 1);
    assert.equal(game.getGravityState().name, 'LEFT');

    game.destroy();
  });
});
