const GAMEPLAY_ACTION_EVENTS = new Set(['interact', 'reflector:rotate']);

const KEY_ACTION_MAP = new Map([
  ['Space', { event: 'interact', label: 'SPACE · Interact' }],
  ['Escape', { event: 'pause', label: 'ESC · Pause' }],
  ['KeyR', { event: 'restart', label: 'R · Restart' }],
  ['KeyQ', { event: 'reflector:rotate', payload: { direction: -1 }, label: 'Q · Rotate CCW' }],
  ['KeyE', { event: 'reflector:rotate', payload: { direction: 1 }, label: 'E · Rotate CW' }],
  ['ArrowLeft', { event: 'move', payload: { axis: 'x', direction: -1 }, label: 'LEFT · Move' }],
  ['KeyA', { event: 'move', payload: { axis: 'x', direction: -1 }, label: 'A · Move Left' }],
  ['ArrowRight', { event: 'move', payload: { axis: 'x', direction: 1 }, label: 'RIGHT · Move' }],
  ['KeyD', { event: 'move', payload: { axis: 'x', direction: 1 }, label: 'D · Move Right' }],
  ['ArrowUp', { event: 'move', payload: { axis: 'y', direction: -1 }, label: 'UP · Move' }],
  ['ArrowDown', { event: 'move', payload: { axis: 'y', direction: 1 }, label: 'DOWN · Move' }],
]);

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function normalizeKeyCode(event) {
  if (event?.code) {
    return event.code;
  }
  const key = event?.key;
  if (!key) {
    return '';
  }
  if (key === ' ') {
    return 'Space';
  }
  if (key.length === 1 && /[a-z]/i.test(key)) {
    return `Key${key.toUpperCase()}`;
  }
  return key;
}

/**
 * Converts browser client coordinates into logical canvas coordinates,
 * accounting for CSS display scaling and element offset.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} clientX
 * @param {number} clientY
 * @returns {{ x: number, y: number }}
 */
export function clientToCanvasCoords(canvas, clientX, clientY) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') {
    return { x: 0, y: 0 };
  }

  const rect = canvas.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }

  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}

/**
 * Creates a centralized keyboard and mouse input manager for the game.
 *
 * @param {{
 *   target?: EventTarget,
 *   canvas?: HTMLCanvasElement,
 *   now?: () => number
 * }} [options]
 */
export function createInputManager({
  target = globalThis.window,
  canvas = null,
  now = () => Date.now(),
} = {}) {
  const pressedKeys = new Set();
  const subscribers = new Map();
  let destroyed = false;
  let lastSignal = 'Standby';

  const mouse = {
    x: 0,
    y: 0,
    inside: false,
    moved: false,
    isDown: false,
    lastClick: null,
  };

  function emit(eventName, payload) {
    const handlers = subscribers.get(eventName);
    if (!handlers) {
      return;
    }
    for (const handler of [...handlers]) {
      handler(payload);
    }
  }

  function emitFeedback() {
    emit('feedback', getFeedbackState());
  }

  function onKeyDown(event) {
    if (destroyed) {
      return;
    }

    const code = normalizeKeyCode(event);
    if (!code) {
      return;
    }

    if (PREVENT_DEFAULT_CODES.has(code)) {
      event.preventDefault?.();
    }

    if (event.repeat || pressedKeys.has(code)) {
      return;
    }

    pressedKeys.add(code);

    const mapping = KEY_ACTION_MAP.get(code);
    if (mapping) {
      lastSignal = mapping.label;
      const actionPayload = { ...(mapping.payload ?? {}), code };
      emit(mapping.event, actionPayload);
      if (GAMEPLAY_ACTION_EVENTS.has(mapping.event)) {
        emit('gameplay:action', {
          type: mapping.event,
          source: 'keyboard',
          ...actionPayload,
        });
      }
    } else {
      lastSignal = code;
    }

    emitFeedback();
  }

  function onKeyUp(event) {
    if (destroyed) {
      return;
    }
    const code = normalizeKeyCode(event);
    if (code && pressedKeys.delete(code)) {
      emitFeedback();
    }
  }

  function onWindowBlur() {
    if (destroyed || pressedKeys.size === 0) {
      return;
    }
    pressedKeys.clear();
    emitFeedback();
  }

  function onMouseMove(event) {
    if (destroyed || !canvas) {
      return;
    }
    const { x, y } = clientToCanvasCoords(canvas, event.clientX, event.clientY);
    mouse.x = x;
    mouse.y = y;
    mouse.inside = true;
    mouse.moved = true;
    emitFeedback();
  }

  function onMouseDown(event) {
    if (destroyed || !canvas || event.button !== 0) {
      return;
    }
    const { x, y } = clientToCanvasCoords(canvas, event.clientX, event.clientY);
    mouse.x = x;
    mouse.y = y;
    mouse.inside = true;
    mouse.isDown = true;
    mouse.lastClick = { x, y, timestamp: now() };
    lastSignal = `CLICK (${Math.round(x)}, ${Math.round(y)})`;

    emit('reflector:select', { x, y });
    emit('interact', { source: 'mouse', x, y });
    emit('gameplay:action', { type: 'reflector:select', source: 'mouse', x, y });
    emitFeedback();
  }

  function onMouseUp(event) {
    if (destroyed || (event?.button !== undefined && event.button !== 0)) {
      return;
    }
    if (mouse.isDown) {
      mouse.isDown = false;
      emitFeedback();
    }
  }

  function onMouseLeave() {
    if (destroyed) {
      return;
    }
    mouse.inside = false;
    emitFeedback();
  }

  const canBindTarget = Boolean(target && typeof target.addEventListener === 'function');
  const canBindCanvas = Boolean(canvas && typeof canvas.addEventListener === 'function');

  const targetBindings = canBindTarget
    ? [
        ['keydown', onKeyDown],
        ['keyup', onKeyUp],
        ['blur', onWindowBlur],
        ['mouseup', onMouseUp],
      ]
    : [];

  const canvasBindings = canBindCanvas
    ? [
        ['mousemove', onMouseMove],
        ['mousedown', onMouseDown],
        ['mouseleave', onMouseLeave],
      ]
    : [];

  for (const [type, handler] of targetBindings) {
    target.addEventListener(type, handler);
  }
  for (const [type, handler] of canvasBindings) {
    canvas.addEventListener(type, handler);
  }

  function isKeyPressed(code) {
    return pressedKeys.has(code);
  }

  function getPressedKeys() {
    return [...pressedKeys];
  }

  function getDirectionalInput() {
    const left = pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA');
    const right = pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD');
    const up = pressedKeys.has('ArrowUp');
    const down = pressedKeys.has('ArrowDown');

    return {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
    };
  }

  function getMouseState() {
    return {
      x: mouse.x,
      y: mouse.y,
      inside: mouse.inside,
      moved: mouse.moved,
      isDown: mouse.isDown,
      lastClick: mouse.lastClick ? { ...mouse.lastClick } : null,
    };
  }

  function getFeedbackState() {
    return {
      pressedKeys: getPressedKeys(),
      direction: getDirectionalInput(),
      mouse: getMouseState(),
      lastSignal,
    };
  }

  function on(eventName, handler) {
    if (destroyed || typeof handler !== 'function') {
      return () => {};
    }
    if (!subscribers.has(eventName)) {
      subscribers.set(eventName, new Set());
    }
    subscribers.get(eventName).add(handler);
    return () => {
      subscribers.get(eventName)?.delete(handler);
    };
  }

  function destroy() {
    if (destroyed) {
      return;
    }
    destroyed = true;

    for (const [type, handler] of targetBindings) {
      target.removeEventListener(type, handler);
    }
    for (const [type, handler] of canvasBindings) {
      canvas.removeEventListener(type, handler);
    }

    pressedKeys.clear();
    subscribers.clear();
  }

  return {
    isKeyPressed,
    getPressedKeys,
    getDirectionalInput,
    getMouseState,
    getFeedbackState,
    on,
    destroy,
  };
}
