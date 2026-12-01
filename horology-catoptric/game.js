import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './src/config.js';
import { createInputManager } from './src/input.js';
import { createScene, renderEnvironment } from './src/renderer.js';
import { createInitialState } from './src/state.js';

export { createInitialState };

/**
 * Initializes the HTML5 Canvas, creates the initial game state,
 * builds the pocketwatch scene, attaches input management, and prepares the animation loop.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {{ target?: EventTarget, enableInput?: boolean }} [options]
 */
export function initGame(canvas, options = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('A valid HTML5 canvas element is required to initialize the game.');
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context from canvas.');
  }

  if (!canvas.width || canvas.width <= 0) {
    canvas.width = DEFAULT_CANVAS_WIDTH;
  }
  if (!canvas.height || canvas.height <= 0) {
    canvas.height = DEFAULT_CANVAS_HEIGHT;
  }

  const state = createInitialState();
  const scene = createScene(canvas.width, canvas.height);
  const enableInput = options.enableInput ?? true;
  const input = enableInput
    ? createInputManager({
        target: options.target ?? globalThis.window,
        canvas,
      })
    : null;

  let rafId = null;
  let running = false;
  let startTimeMs = null;
  let lastTrace = null;

  function render(timeSeconds = 0) {
    const feedback = input
      ? { ...input.getFeedbackState(), nowMs: Date.now() }
      : null;
    lastTrace = renderEnvironment(ctx, canvas.width, canvas.height, state, timeSeconds, scene, feedback);
    return lastTrace;
  }

  function start(raf = globalThis.requestAnimationFrame) {
    if (running || typeof raf !== 'function') {
      return;
    }

    running = true;
    startTimeMs = null;

    const tick = (timestampMs) => {
      if (!running) {
        return;
      }
      if (startTimeMs === null) {
        startTimeMs = timestampMs;
      }
      const elapsedSeconds = (timestampMs - startTimeMs) / 1000;
      render(elapsedSeconds);
      if (running) {
        rafId = raf(tick);
      }
    };

    rafId = raf(tick);
  }

  function stop(caf = globalThis.cancelAnimationFrame) {
    running = false;
    if (rafId !== null && typeof caf === 'function') {
      caf(rafId);
    }
    rafId = null;
  }

  function destroy(caf = globalThis.cancelAnimationFrame) {
    stop(caf);
    input?.destroy();
  }

  const initialTrace = render(0);

  return {
    canvas,
    ctx,
    state,
    scene,
    input,
    getLastTrace: () => lastTrace ?? initialTrace,
    render,
    start,
    stop,
    destroy,
  };
}

function bindInputUiFeedback(input) {
  if (!input) {
    return () => {};
  }

  const cursorEl = document.getElementById('hud-cursor');
  const signalEl = document.getElementById('hud-input-signal');
  const keyBadges = [...document.querySelectorAll('.controls-bar kbd[data-key]')];

  const syncUi = (feedback) => {
    if (cursorEl) {
      cursorEl.textContent = feedback.mouse.inside
        ? `${Math.round(feedback.mouse.x)}, ${Math.round(feedback.mouse.y)}`
        : '—';
    }
    if (signalEl) {
      signalEl.textContent = feedback.lastSignal;
    }

    const pressed = new Set(feedback.pressedKeys);
    for (const badge of keyBadges) {
      const keys = badge.dataset.key.split(',');
      const isMouseDown = keys.includes('MouseLeft') && feedback.mouse.isDown;
      const isKeyActive = keys.some((code) => pressed.has(code));
      badge.classList.toggle('is-active', isKeyActive || isMouseDown);
    }
  };

  syncUi(input.getFeedbackState());
  return input.on('feedback', syncUi);
}

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const game = initGame(canvas);
  const unsubscribeUi = bindInputUiFeedback(game.input);
  const trace = game.getLastTrace?.();
  const receiverSlots = [...document.querySelectorAll('.hud-reserved-slots .receiver-slot')];
  if (trace && receiverSlots.length > 0) {
    const hitCount = trace.illuminatedReceiverIds.length;
    receiverSlots.forEach((slot, idx) => {
      slot.classList.toggle('is-illuminated', idx < hitCount);
    });
  }
  game.start();

  const cleanup = () => {
    unsubscribeUi();
    game.destroy();
  };

  window.addEventListener('pagehide', cleanup, { once: true });
  window.__HOROLOGY_GAME__ = game;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapBrowserGame);
  } else {
    bootstrapBrowserGame();
  }
}
