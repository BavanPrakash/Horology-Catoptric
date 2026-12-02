import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initGame } from '../game.js';
import { createScene, renderEnvironment } from '../src/renderer.js';
import { createInitialState } from '../src/state.js';

function createMockCanvas(width = 960, height = 600) {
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

  return {
    width,
    height,
    getContext: (type) => (type === '2d' ? ctx : null),
    _ctx: ctx,
    _calls: calls,
  };
}

describe('Phase 18 – UI, HUD, Menu, and Pause Overlay', () => {
  it('1. renders a distinct Paused overlay on Canvas when state.status is paused', () => {
    const canvas = createMockCanvas();
    const state = createInitialState();
    state.status = 'paused';

    renderEnvironment(canvas._ctx, 960, 600, state, 0, createScene(960, 600));
    const texts = canvas._calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());

    assert.ok(texts.some((t) => t.includes('PAUSED')));
  });

  it('2. index.html includes Main Menu overlay, Menu button, updated badge/controls, and required IDs', () => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

    assert.ok(html.includes('id="main-menu-overlay"'));
    assert.ok(html.includes('id="btn-start-game"'));
    assert.ok(html.includes('id="btn-main-menu"'));
    assert.ok(html.includes('id="hud-objective"'));
    assert.ok(!html.includes('Phase XI'));
    assert.ok(!html.includes('Platformer'));
    assert.ok(!html.includes('Aim / Step'));

    // Required existing selectors preserved
    for (const id of [
      'game-canvas',
      'completion-controls',
      'btn-next-level',
      'next-level-label',
      'game-completed-badge',
      'btn-restart',
      'btn-reset-game',
      'reset-confirm-dialog',
      'btn-confirm-reset',
      'btn-cancel-reset',
      'hud-level',
      'hud-difficulty',
      'hud-actions',
      'hud-gravity',
      'hud-rotations',
      'hud-status',
      'hud-selected',
      'hud-cursor',
      'hud-input-signal',
      'hud-unlock-notice',
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Missing preserved DOM id="${id}"`);
    }
  });

  it('3. style.css includes accessible :focus-visible styling and Main Menu/responsive rules', () => {
    const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
    assert.ok(css.includes(':focus-visible'));
    assert.ok(css.includes('.main-menu-overlay'));
    assert.ok(css.includes('@media (max-width: 980px)'));
    assert.ok(css.includes('@media (max-width: 560px)'));
  });

  it('4. initGame toggles pause cleanly via Escape without corrupting state', () => {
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
    const canvas = createMockCanvas();
    const game = initGame(canvas, { target });

    assert.equal(game.state.status, 'playing');
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keyup', { code: 'Escape', key: 'Escape' });
    assert.equal(game.state.status, 'paused');

    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    target.dispatch('keyup', { code: 'Escape', key: 'Escape' });
    assert.equal(game.state.status, 'playing');
    game.destroy();
  });
});
