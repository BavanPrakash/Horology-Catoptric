import { DEFAULT_CANVAS_HEIGHT, DEFAULT_CANVAS_WIDTH, THEME } from './src/config.js';
import { createInitialState } from './src/state.js';

export { createInitialState };

/**
 * Renders a minimal Phase 1 pocketwatch interior backdrop onto the canvas.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {ReturnType<typeof createInitialState>} state
 */
function renderFoundationFrame(ctx, width, height, state) {
  ctx.save();

  ctx.fillStyle = THEME.interiorDark;
  ctx.fillRect(0, 0, width, height);

  const centerX = width / 2;
  const centerY = height / 2;
  const bezelRadius = Math.min(width, height) * 0.42;

  ctx.beginPath();
  ctx.arc(centerX, centerY, bezelRadius, 0, Math.PI * 2);
  ctx.fillStyle = THEME.interiorPanel;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(centerX, centerY, bezelRadius - 14, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.agedBronze;
  ctx.stroke();

  ctx.fillStyle = THEME.goldenSunlight;
  ctx.font = '600 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOROLOGY CATOPTRIC', centerX, centerY - 16);

  ctx.fillStyle = THEME.ivoryText;
  ctx.font = '15px Georgia, serif';
  ctx.fillText(
    `Level ${state.currentLevel}  •  Status: ${state.status}  •  Phase 1 Foundation`,
    centerX,
    centerY + 20
  );

  ctx.restore();
}

/**
 * Initializes the HTML5 Canvas and creates the initial game state.
 *
 * @param {HTMLCanvasElement} canvas
 * @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, state: ReturnType<typeof createInitialState> }}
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
  renderFoundationFrame(ctx, canvas.width, canvas.height, state);

  return { canvas, ctx, state };
}

function bootstrapBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    return;
  }

  const game = initGame(canvas);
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
