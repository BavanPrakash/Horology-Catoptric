import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH } from './src/config.js';
import { createScene, renderEnvironment } from './src/renderer.js';
import { createInitialState } from './src/state.js';

export { createInitialState };

/**
 * Initializes the HTML5 Canvas, creates the initial game state,
 * builds the pocketwatch scene, and prepares the animation loop.
 *
 * @param {HTMLCanvasElement} canvas
 * @returns {{
 *   canvas: HTMLCanvasElement,
 *   ctx: CanvasRenderingContext2D,
 *   state: ReturnType<typeof createInitialState>,
 *   scene: ReturnType<typeof createScene>,
 *   render: (timeSeconds?: number) => void,
 *   start: (raf?: typeof requestAnimationFrame) => void,
 *   stop: (caf?: typeof cancelAnimationFrame) => void
 * }}
 */
export function initGame(canvas) {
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

  let rafId = null;
  let running = false;
  let startTimeMs = null;

  function render(timeSeconds = 0) {
    renderEnvironment(ctx, canvas.width, canvas.height, state, timeSeconds, scene);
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

  render(0);

  return { canvas, ctx, state, scene, render, start, stop };
}

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const game = initGame(canvas);
  game.start();

  if (typeof window !== 'undefined') {
    window.__HOROLOGY_GAME__ = game;
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapBrowserGame);
  } else {
    bootstrapBrowserGame();
  }
}
