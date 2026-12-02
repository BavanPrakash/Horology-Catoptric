import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bindStartPageNavigation, initGame } from '../game.js';

function createMockElement(id, initialHidden = true) {
  const listeners = new Map();
  let addCount = 0;
  let focusCount = 0;

  return {
    id,
    hidden: initialHidden,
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
    focus() {
      focusCount += 1;
    },
    getListenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
    get addCount() {
      return addCount;
    },
    get focusCount() {
      return focusCount;
    },
  };
}

function createNavigationDom() {
  const startingPageOverlayEl = createMockElement('starting-page-overlay', true);
  const startingPageHomeEl = createMockElement('starting-page-home', false);
  const howToPlayPanelEl = createMockElement('how-to-play-panel', true);
  const mainMenuOverlayEl = createMockElement('main-menu-overlay', true);
  const playGameBtn = createMockElement('btn-play-game', false);
  const howToPlayBtn = createMockElement('btn-how-to-play', false);
  const howToPlayBackBtn = createMockElement('btn-how-to-play-back', false);
  const backToStartBtn = createMockElement('btn-back-to-start', false);
  const startGameBtn = createMockElement('btn-start-game', false);

  const nav = bindStartPageNavigation({
    startingPageOverlayEl,
    startingPageHomeEl,
    howToPlayPanelEl,
    mainMenuOverlayEl,
    playGameBtn,
    howToPlayBtn,
    howToPlayBackBtn,
    backToStartBtn,
    startGameBtn,
  });

  return {
    nav,
    startingPageOverlayEl,
    startingPageHomeEl,
    howToPlayPanelEl,
    mainMenuOverlayEl,
    playGameBtn,
    howToPlayBtn,
    howToPlayBackBtn,
    backToStartBtn,
    startGameBtn,
  };
}

function createCanvasHarness() {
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
  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
  };
  return { target, canvas };
}

describe('Dedicated Starting Page & Navigation', () => {
  it('1. renders Starting Page HTML/CSS structure with title, subtitle, gears, and How To Play instructions', () => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

    assert.ok(html.includes('id="starting-page-overlay"'));
    assert.ok(html.includes('HOROLOGY CATOPTRIC'));
    assert.ok(html.includes('A Journey Through Time and Light'));
    assert.ok(html.includes('id="btn-play-game"'));
    assert.ok(html.includes('PLAY GAME'));
    assert.ok(html.includes('id="btn-how-to-play"'));
    assert.ok(html.includes('HOW TO PLAY'));
    assert.ok(html.includes('id="how-to-play-panel"'));
    assert.ok(html.includes('id="btn-how-to-play-back"'));
    assert.ok(html.includes('id="btn-back-to-start"'));
    assert.ok(html.includes('start-gear'));

    // How To Play explanations required
    const lowerHtml = html.toLowerCase();
    for (const topic of ['rotation', 'reflect', 'gravity', 'mainspring', 'movement', 'unlock']) {
      assert.ok(lowerHtml.includes(topic), `Expected How To Play section to mention ${topic}`);
    }

    assert.ok(css.includes('.starting-page-overlay'));
    assert.ok(css.includes('@keyframes spinGearCW'));
    assert.ok(css.includes('.how-to-play-grid'));
  });

  it('2. shows Starting Page on initial launch and navigates PLAY GAME -> Main Menu without starting Level 1 directly', () => {
    const dom = createNavigationDom();
    dom.nav.openStartingPage();

    assert.equal(dom.startingPageOverlayEl.hidden, false);
    assert.equal(dom.startingPageHomeEl.hidden, false);
    assert.equal(dom.howToPlayPanelEl.hidden, true);
    assert.equal(dom.mainMenuOverlayEl.hidden, true);

    let levelStarted = false;
    dom.startGameBtn.addEventListener('click', () => {
      levelStarted = true;
    });

    // Clicking PLAY GAME switches to Main Menu without auto-starting Level 1
    dom.playGameBtn.click();
    assert.equal(dom.startingPageOverlayEl.hidden, true);
    assert.equal(dom.mainMenuOverlayEl.hidden, false);
    assert.equal(levelStarted, false);

    dom.nav.destroy();
  });

  it('3. toggles HOW TO PLAY and Back navigation cleanly within Starting Page', () => {
    const dom = createNavigationDom();
    dom.nav.openStartingPage();

    dom.howToPlayBtn.click();
    assert.equal(dom.startingPageOverlayEl.hidden, false);
    assert.equal(dom.startingPageHomeEl.hidden, true);
    assert.equal(dom.howToPlayPanelEl.hidden, false);

    dom.howToPlayBackBtn.click();
    assert.equal(dom.startingPageOverlayEl.hidden, false);
    assert.equal(dom.howToPlayPanelEl.hidden, true);
    assert.equal(dom.startingPageHomeEl.hidden, false);

    dom.nav.destroy();
  });

  it('4. supports returning to the Starting Page from Main Menu', () => {
    const dom = createNavigationDom();
    dom.nav.openStartingPage();
    dom.playGameBtn.click();
    assert.equal(dom.mainMenuOverlayEl.hidden, false);
    assert.equal(dom.startingPageOverlayEl.hidden, true);

    dom.backToStartBtn.click();
    assert.equal(dom.mainMenuOverlayEl.hidden, true);
    assert.equal(dom.startingPageOverlayEl.hidden, false);
    assert.equal(dom.startingPageHomeEl.hidden, false);
    assert.equal(dom.howToPlayPanelEl.hidden, true);

    dom.nav.destroy();
  });

  it('5. preserves sequential level unlocking and blocks gameplay while Starting Page is open', () => {
    const dom = createNavigationDom();
    dom.nav.openStartingPage();

    const { target, canvas } = createCanvasHarness();
    const isOverlayClosed = () =>
      dom.startingPageOverlayEl.hidden && dom.mainMenuOverlayEl.hidden;
    const game = initGame(canvas, {
      target,
      storage: null,
      canPause: isOverlayClosed,
      canInteract: isOverlayClosed,
    });

    // Gameplay blocked while Starting Page is visible
    target.dispatch('keydown', { code: 'KeyE', key: 'e', repeat: false });
    target.dispatch('keydown', { code: 'Escape', key: 'Escape', repeat: false });
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.status, 'playing');

    // Locked Level 2 remains protected across Starting Page -> Main Menu flow
    dom.playGameBtn.click();
    assert.equal(game.progression.isLevelUnlocked(1), true);
    assert.equal(game.progression.isLevelUnlocked(2), false);
    assert.equal(game.loadLevel(2), null);

    // Completing Level 1 unlocks Level 2 cleanly
    dom.nav.closeMainMenu();
    const [, r2] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(r2.x, r2.y);
    for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
      game.rotateSelectedReflector(1);
    }
    assert.equal(game.state.status, 'completed');
    assert.equal(game.progression.isLevelUnlocked(2), true);

    game.destroy();
    dom.nav.destroy();
  });

  it('6. avoids duplicate event listeners and duplicate animation loops', () => {
    const dom = createNavigationDom();
    assert.equal(dom.playGameBtn.addCount, 1);
    assert.equal(dom.howToPlayBtn.addCount, 1);
    assert.equal(dom.howToPlayBackBtn.addCount, 1);
    assert.equal(dom.backToStartBtn.addCount, 1);

    const { target, canvas } = createCanvasHarness();
    const game = initGame(canvas, { target, storage: null });
    const scheduled = [];
    const cancelled = [];
    const mockRaf = (cb) => {
      scheduled.push(cb);
      return scheduled.length;
    };
    const mockCaf = (id) => {
      cancelled.push(id);
    };

    // Calling start multiple times must schedule only one active rAF loop
    game.start(mockRaf);
    game.start(mockRaf);
    assert.equal(scheduled.length, 1);

    dom.nav.destroy();
    assert.equal(dom.playGameBtn.getListenerCount('click'), 0);
    assert.equal(dom.howToPlayBtn.getListenerCount('click'), 0);
    assert.equal(dom.howToPlayBackBtn.getListenerCount('click'), 0);
    assert.equal(dom.backToStartBtn.getListenerCount('click'), 0);

    game.destroy(mockCaf);
    assert.deepStrictEqual(cancelled, [1]);
  });
});
