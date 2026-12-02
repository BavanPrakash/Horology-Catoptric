import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initGame } from '../game.js';

function createReleaseHarness() {
  const gradientStub = { addColorStop: () => {} };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineCap: '',
    lineJoin: '',
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    stroke: () => {},
    fill: () => {},
    fillText: () => {},
    setLineDash: () => {},
    translate: () => {},
    rotate: () => {},
    save: () => {},
    restore: () => {},
    createRadialGradient: () => gradientStub,
    createLinearGradient: () => gradientStub,
  };
  return {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
  };
}

describe('Phase 20 – Release readiness & touch/fallback checks', () => {
  it('1. verifies release packaging files, serve script, favicon, and documentation exist', () => {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(pkg.version, '1.0.0');
    assert.ok(pkg.scripts?.start);
    assert.ok(pkg.scripts?.test);
    assert.ok(!pkg.description.toLowerCase().includes('platformer'));

    assert.equal(fs.existsSync(new URL('../README.md', import.meta.url)), true);
    assert.equal(fs.existsSync(new URL('../.gitignore', import.meta.url)), true);
    assert.equal(fs.existsSync(new URL('../assets/favicon.svg', import.meta.url)), true);
    assert.equal(fs.existsSync(new URL('../scripts/serve.mjs', import.meta.url)), true);
  });

  it('2. includes favicon link, touch controls, and responsive modal scroll styles', () => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

    assert.ok(html.includes('href="./assets/favicon.svg"'));
    for (const id of ['btn-rotate-ccw', 'btn-cycle-mirror', 'btn-rotate-cw', 'btn-pause']) {
      assert.ok(html.includes(`id="${id}"`), `Expected control button ${id}`);
    }
    assert.ok(css.includes('overflow-y: auto'));
    assert.ok(css.includes('.completion-controls:not([hidden])'));
  });

  it('3. exposes togglePause & cycleSelectedReflector and reports unsupported levelId cleanly', () => {
    const canvas = createReleaseHarness();
    const unsupportedGame = initGame(canvas, { enableInput: false, levelId: 99 });
    assert.equal(unsupportedGame.getActiveLevel().id, 1);
    assert.match(unsupportedGame.getUnlockNotice(), /does not exist/i);
    unsupportedGame.destroy();

    const game = initGame(canvas, { enableInput: false, levelId: 1 });
    assert.equal(game.state.status, 'playing');
    game.togglePause();
    assert.equal(game.state.status, 'paused');
    game.togglePause();
    assert.equal(game.state.status, 'playing');

    const cycled = game.cycleSelectedReflector();
    assert.equal(cycled?.id, 'level1-reflector-1');
    const rot = game.rotateSelectedReflector(1);
    assert.equal(rot.accepted, true);
    assert.equal(game.state.actions, 1);
    game.destroy();
  });
});
