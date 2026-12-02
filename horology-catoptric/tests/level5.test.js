import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { checkMainspringCollisions } from '../src/hazards/mainspring.js';
import { createLevelManager } from '../src/levels/index.js';
import { createLevel1Config } from '../src/levels/level1.js';
import { createLevel2Config } from '../src/levels/level2.js';
import { createLevel3Config } from '../src/levels/level3.js';
import { createLevel4Config } from '../src/levels/level4.js';
import { createLevel5Config } from '../src/levels/level5.js';
import { createProgressionManager } from '../src/progression.js';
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

describe('Phase 16 – Level 5 Configuration & Foundation ("The Horological Masterpiece")', () => {
  it('1, 3, 4, 5. defines valid Level 5 metadata, reflectors, receiver, hazards, escapement, 4-direction gravity, and master mechanism', () => {
    const level5 = createLevel5Config();

    assert.equal(level5.id, 5);
    assert.equal(level5.name, 'The Horological Masterpiece');
    assert.equal(level5.difficulty, 'Final');
    assert.deepStrictEqual(level5.canvas, { width: 960, height: 600 });
    assert.ok(level5.sunSource);
    assert.ok(Array.isArray(level5.reflectors) && level5.reflectors.length >= 5);
    assert.ok(Array.isArray(level5.receivers) && level5.receivers.length === 1);
    assert.equal(level5.receivers[0].illuminated, false);
    assert.ok(Array.isArray(level5.escapements) && level5.escapements.length >= 1);
    assert.ok(Array.isArray(level5.obstacles) && level5.obstacles.length >= 3);
    assert.ok(Array.isArray(level5.hazards) && level5.hazards.length >= 2);
    assert.ok(level5.gravityConfig && level5.gravityConfig.enabled);
    assert.ok(level5.gravityBody);
    assert.ok(level5.masterMechanism);
    assert.equal(level5.masterMechanism.state, 'dormant');
    assert.equal(level5.masterMechanism.activated, false);
    assert.equal(checkMainspringCollisions(level5.gravityBody, level5.hazards).collided, false);
  });

  it('2. places all Level 5 gameplay objects cleanly within canvas and chamber boundaries', () => {
    const level5 = createLevel5Config();
    const { width, height } = level5.canvas;
    const { cx, cy, innerRadius } = level5.chamber;

    const withinChamber = (x, y, margin = 0) => {
      assert.ok(x >= margin && x <= width - margin, `x=${x} out of canvas bounds`);
      assert.ok(y >= margin && y <= height - margin, `y=${y} out of canvas bounds`);
      assert.ok(Math.hypot(x - cx, y - cy) <= innerRadius - margin, `(${x},${y}) exceeds chamber radius`);
    };

    withinChamber(level5.sunSource.x, level5.sunSource.y, 10);
    withinChamber(level5.gravityBody.x, level5.gravityBody.y, level5.gravityBody.radius);
    for (const r of level5.reflectors) withinChamber(r.x, r.y, 10);
    for (const esc of level5.escapements) withinChamber(esc.x, esc.y, 10);
    for (const rec of level5.receivers) withinChamber(rec.x, rec.y, rec.radius);
    for (const h of level5.hazards) {
      if (h.axis === 'horizontal') {
        withinChamber(h.min, h.y, h.radius);
        withinChamber(h.max, h.y, h.radius);
      } else {
        withinChamber(h.x, h.min, h.radius);
        withinChamber(h.x, h.max, h.radius);
      }
    }
    for (const obs of level5.obstacles) {
      withinChamber(obs.x, obs.y, 0);
      withinChamber(obs.x + obs.width, obs.y + obs.height, 0);
    }
  });

  it('11, 12, 13. registers Level 5 in Level Manager, blocks locked access, preserves Levels 1–4, and renders distinctly', () => {
    const manager = createLevelManager();
    assert.deepStrictEqual(manager.getSupportedLevelIds(), [1, 2, 3, 4, 5]);
    assert.throws(() => manager.loadLevel(6), /level 6/i);

    const loaded5 = manager.loadLevel(5);
    assert.equal(loaded5.id, 5);
    assert.equal(loaded5.name, 'The Horological Masterpiece');

    // Locked Level 5 cannot be loaded directly via initGame/loadLevel
    const lockedProgression = createProgressionManager({ storage: null });
    const canvas = createMockCanvas();
    const lockedGame = initGame(canvas, {
      enableInput: false,
      levelId: 5,
      progression: lockedProgression,
    });
    assert.equal(lockedGame.getActiveLevel().id, 1);
    assert.equal(lockedGame.loadLevel(5), null);
    assert.match(lockedGame.getUnlockNotice(), /previous level/i);
    lockedGame.destroy();

    // Unlocked progression loads Level 5 cleanly, renders distinctly, and resets masterMechanism
    for (let i = 1; i <= 4; i += 1) lockedProgression.completeLevel(i);
    const game5 = initGame(canvas, {
      enableInput: false,
      levelId: 5,
      progression: lockedProgression,
    });
    assert.equal(game5.getActiveLevel().id, 5);
    assert.equal(game5.state.status, 'playing');

    // Illuminating only receiver without other masterMechanism conditions must NOT complete Level 5
    game5.getActiveLevel().receivers[0].illuminated = true;
    game5.render(0);
    assert.equal(game5.state.status, 'playing');

    // Reset restores clean dormant master mechanism
    game5.getActiveLevel().masterMechanism.activated = true;
    game5.getActiveLevel().masterMechanism.state = 'activated';
    game5.resetLevel();
    assert.equal(game5.getActiveLevel().masterMechanism.activated, false);
    assert.equal(game5.getActiveLevel().masterMechanism.state, 'dormant');
    game5.destroy();

    // Render distinction check (draws Level 5 & Master Seal inscriptions)
    const state5 = createInitialState();
    state5.currentLevel = 5;
    canvas._calls.length = 0;
    renderEnvironment(canvas._ctx, 960, 600, state5, 0, createScene(960, 600), null, null, loaded5);
    const texts = canvas._calls.filter(([n]) => n === 'fillText').map(([, t]) => String(t).toUpperCase());
    assert.ok(texts.some((t) => t.includes('THE HOROLOGICAL MASTERPIECE')));
    assert.ok(texts.some((t) => t.includes('MASTER SEAL')));

    // Levels 1–4 unchanged
    assert.equal(createLevel1Config().reflectors.length, 2);
    assert.equal(createLevel2Config().reflectors.length, 3);
    assert.equal(createLevel3Config().reflectors.length, 4);
    assert.equal(createLevel4Config().reflectors.length, 4);
  });
});
