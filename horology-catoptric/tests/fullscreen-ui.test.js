import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bindFloatingPanelsController, initGame } from '../game.js';
import { canvasToWorldCoords, createScene, renderEnvironment } from '../src/renderer.js';

function createMockElement(id, hidden = true) {
  const listeners = new Map();
  const attrs = new Map();
  let addCount = 0;

  return {
    id,
    hidden,
    addEventListener(type, fn) {
      addCount += 1;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    click() {
      for (const fn of [...(listeners.get('click') ?? [])]) {
        fn({ target: this, preventDefault() {}, stopPropagation() {} });
      }
    },
    dispatchClickOnSelf() {
      this.click();
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    focus() {},
    getListenerCount: (type) => listeners.get(type)?.size ?? 0,
    get addCount() {
      return addCount;
    },
  };
}

function createMemoryProgressionUnlocked5() {
  const completed = new Set();
  return {
    isLevelUnlocked: () => true,
    isLevelCompleted: (id) => completed.has(id),
    completeLevel: (id) => {
      completed.add(id);
      return { changed: true, completedLevel: id, newlyUnlockedLevel: id < 5 ? id + 1 : null, gameCompleted: id === 5 };
    },
    getHighestUnlockedLevel: () => 5,
    getCompletedLevels: () => [...completed].sort((a, b) => a - b),
    isGameCompleted: () => completed.has(5),
    resetProgress: () => completed.clear(),
    getSnapshot: () => ({ highestUnlockedLevel: 5, completedLevels: [...completed], gameCompleted: completed.has(5) }),
  };
}

function createCanvasHarness() {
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

describe('Full-Screen Floating UI Redesign', () => {
  it('1 & 2. verifies full-screen structure, floating HUD corners, and floating gameplay controls in HTML/CSS', () => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

    // No permanently visible static top title header or bottom footer controls-bar outside telemetry
    assert.ok(!html.includes('class="watch-header"'));

    // Floating HUD clusters (TL: level/difficulty + compact status; TR: menu/sound/settings/telemetry)
    for (const id of [
      'floating-hud-tl',
      'floating-hud-tr',
      'hud-level',
      'hud-difficulty',
      'hud-gravity',
      'hud-actions',
      'hud-selected',
      'hud-status',
      'btn-toggle-telemetry',
      'btn-audio-mute',
      'btn-open-settings',
      'btn-main-menu',
      'floating-controls-bl',
      'floating-controls-br',
      'btn-rotate-ccw',
      'btn-cycle-mirror',
      'btn-rotate-cw',
      'btn-pause',
      'btn-restart',
    ]) {
      assert.ok(html.includes(`id="${id}"`), `Missing floating UI element #${id}`);
    }

    // Telemetry drawer starts collapsed (hidden)
    assert.match(html, /id="telemetry-panel"[^>]*hidden/);
    assert.match(html, /id="settings-overlay"[^>]*hidden/);

    // Responsive CSS preserves aspect ratio and full viewport scaling without distortion
    assert.ok(css.includes('aspect-ratio: 960 / 600'));
    assert.ok(css.includes('100dvh'));
    assert.ok(css.includes('.floating-hud-top'));
    assert.ok(css.includes('.floating-hud-bottom'));
    assert.ok(css.includes('@media (max-width: 980px)'));
    assert.ok(css.includes('@media (max-width: 720px)'));
    assert.ok(css.includes('@media (max-width: 560px)'));
  });

  it('3 & 4. opens/closes Settings popup and collapsible Mechanism Telemetry drawer cleanly without listener leaks', () => {
    const settingsOverlayEl = createMockElement('settings-overlay', true);
    const openSettingsBtn = createMockElement('btn-open-settings', false);
    const closeSettingsBtn = createMockElement('btn-settings-close', false);
    const telemetryPanelEl = createMockElement('telemetry-panel', true);
    const toggleTelemetryBtn = createMockElement('btn-toggle-telemetry', false);
    const closeTelemetryBtn = createMockElement('btn-close-telemetry', false);

    const panels = bindFloatingPanelsController({
      settingsOverlayEl,
      openSettingsBtn,
      closeSettingsBtn,
      telemetryPanelEl,
      toggleTelemetryBtn,
      closeTelemetryBtn,
    });

    // Settings popup open / close / backdrop click
    openSettingsBtn.click();
    assert.equal(settingsOverlayEl.hidden, false);
    closeSettingsBtn.click();
    assert.equal(settingsOverlayEl.hidden, true);
    openSettingsBtn.click();
    settingsOverlayEl.dispatchClickOnSelf();
    assert.equal(settingsOverlayEl.hidden, true);

    // Telemetry drawer toggle & close
    assert.equal(telemetryPanelEl.hidden, true);
    toggleTelemetryBtn.click();
    assert.equal(telemetryPanelEl.hidden, false);
    assert.equal(toggleTelemetryBtn.getAttribute('aria-expanded'), 'true');
    closeTelemetryBtn.click();
    assert.equal(telemetryPanelEl.hidden, true);
    assert.equal(toggleTelemetryBtn.getAttribute('aria-expanded'), 'false');

    // No duplicate listeners & clean destroy
    assert.equal(openSettingsBtn.addCount, 1);
    assert.equal(toggleTelemetryBtn.addCount, 1);
    panels.destroy();
    assert.equal(openSettingsBtn.getListenerCount('click'), 0);
    assert.equal(closeSettingsBtn.getListenerCount('click'), 0);
    assert.equal(toggleTelemetryBtn.getListenerCount('click'), 0);
    assert.equal(closeTelemetryBtn.getListenerCount('click'), 0);
  });

  it('5 & 6. preserves Pause/Resume, Restart, Reset Game, and compatibility across all 5 levels', () => {
    const canvas = createCanvasHarness();
    const game = initGame(canvas, {
      enableInput: false,
      progression: createMemoryProgressionUnlocked5(),
    });

    for (const id of [1, 2, 3, 4, 5]) {
      const loaded = game.loadLevel(id);
      assert.equal(loaded.id, id);
      assert.equal(game.state.status, 'playing');

      // Rotate first mirror and verify Pause -> Resume -> Restart per chamber
      const [m1] = loaded.reflectors;
      game.selectReflectorAt(m1.x, m1.y);
      game.rotateSelectedReflector(1);
      assert.equal(game.state.actions, 1);

      game.togglePause();
      assert.equal(game.state.status, 'paused');
      game.togglePause();
      assert.equal(game.state.status, 'playing');

      game.resetLevel();
      assert.equal(game.state.actions, 0);
      assert.equal(game.state.status, 'playing');
    }

    const cancelled = game.requestResetGame(() => false);
    assert.equal(cancelled.reset, false);

    const confirmed = game.requestResetGame(() => true);
    assert.equal(confirmed.reset, true);
    assert.equal(game.getActiveLevel().id, 1);

    game.destroy();
  });

  it('7. enlarges pocket watch uniformly with canvasToWorldCoords inverse hitbox alignment & bounds clearance', () => {
    const scene = createScene(960, 600);
    assert.ok(scene.watchZoom > 1.1, 'expected enlarged pocket watch scale factor');

    const zoomedRadius = scene.outerRadius * scene.watchZoom;
    const topBezel = scene.viewCy - zoomedRadius;
    const bottomBezel = scene.viewCy + zoomedRadius;
    assert.ok(topBezel > 25, 'expected clearance above bezel for winding crown inside canvas');
    assert.ok(bottomBezel < 596, 'expected bottom clearance inside 600px canvas height');

    // Clicking exact transformed canvas position maps back exactly to mirror coordinates
    const worldTarget = { x: 424, y: 268 };
    const canvasClickX = scene.viewCx + (worldTarget.x - scene.cx) * scene.watchZoom;
    const canvasClickY = scene.viewCy + (worldTarget.y - scene.cy) * scene.watchZoom;
    const mappedBack = canvasToWorldCoords(scene, canvasClickX, canvasClickY);
    assert.ok(Math.abs(mappedBack.x - worldTarget.x) < 1e-6);
    assert.ok(Math.abs(mappedBack.y - worldTarget.y) < 1e-6);

    // renderEnvironment invokes equal x/y uniform scale (no stretching)
    const scales = [];
    const gradientStub = { addColorStop: () => {} };
    const ctx = {
      fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', lineCap: '', lineJoin: '',
      fillRect: () => {}, strokeRect: () => {}, beginPath: () => {}, closePath: () => {}, moveTo: () => {}, lineTo: () => {},
      quadraticCurveTo: () => {}, arc: () => {}, stroke: () => {}, fill: () => {}, fillText: () => {}, setLineDash: () => {},
      translate: () => {}, rotate: () => {}, save: () => {}, restore: () => {},
      scale: (sx, sy) => scales.push([sx, sy]),
      createRadialGradient: () => gradientStub, createLinearGradient: () => gradientStub,
    };
    renderEnvironment(ctx, 960, 600, { status: 'playing', reflectors: [], receivers: [], escapements: [], hazards: [] }, 0, scene);
    assert.ok(scales.length >= 2);
    for (const [sx, sy] of scales) {
      assert.equal(sx, sy);
      assert.equal(sx, scene.watchZoom);
    }
  });
});
