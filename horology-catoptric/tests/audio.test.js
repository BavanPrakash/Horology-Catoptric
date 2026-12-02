import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AUDIO_STORAGE_KEY, createAudioManager } from '../src/audio.js';
import { bindAudioController, initGame } from '../game.js';

function createMockGainNode() {
  const scheduledRamps = [];
  const gainParam = {
    value: 1,
    cancelScheduledValues: () => {},
    setValueAtTime: (val) => {
      gainParam.value = val;
    },
    linearRampToValueAtTime: (val, t) => {
      scheduledRamps.push({ val, t });
      gainParam.value = val;
    },
    exponentialRampToValueAtTime: (val, t) => {
      scheduledRamps.push({ val, t });
      gainParam.value = val;
    },
  };
  return {
    gain: gainParam,
    connectedTo: [],
    disconnected: false,
    scheduledRamps,
    connect(dest) {
      this.connectedTo.push(dest);
    },
    disconnect() {
      this.disconnected = true;
    },
  };
}

function createMockAudioContext() {
  const oscillators = [];
  const gains = [];
  let resumeCalls = 0;
  let suspendCalls = 0;
  let closeCalls = 0;

  const ctx = {
    state: 'suspended',
    currentTime: 0,
    destination: { kind: 'destination' },
    get resumeCalls() {
      return resumeCalls;
    },
    get suspendCalls() {
      return suspendCalls;
    },
    get closeCalls() {
      return closeCalls;
    },
    oscillators,
    gains,
    async resume() {
      resumeCalls += 1;
      ctx.state = 'running';
    },
    async suspend() {
      suspendCalls += 1;
      ctx.state = 'suspended';
    },
    async close() {
      closeCalls += 1;
      ctx.state = 'closed';
    },
    createGain() {
      const node = createMockGainNode();
      gains.push(node);
      return node;
    },
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          value: 440,
          setValueAtTime(v) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v) {
            this.value = v;
          },
        },
        started: false,
        stopped: false,
        disconnected: false,
        onended: null,
        connect() {},
        disconnect() {
          this.disconnected = true;
        },
        start() {
          this.started = true;
        },
        stop() {
          this.stopped = true;
        },
      };
      oscillators.push(osc);
      return osc;
    },
  };

  return ctx;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function createMockEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) {
        fn({ preventDefault() {}, ...event });
      }
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

function createMinimalCanvas() {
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
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
  };
}

describe('Phase Audio – Web Audio engine, lifecycle & controls', () => {
  it('1. defers audio playback until first user interaction (autoplay safe)', () => {
    let createdContexts = 0;
    let mockCtx = null;
    let schedulerCount = 0;
    const intervals = [];

    const audio = createAudioManager({
      createAudioContext: () => {
        createdContexts += 1;
        mockCtx = createMockAudioContext();
        return mockCtx;
      },
      storage: createMemoryStorage(),
      setInterval: (fn) => {
        schedulerCount += 1;
        intervals.push(fn);
        return schedulerCount;
      },
      clearInterval: () => {},
    });

    // Attempting music or SFX before user unlock must not start AudioContext
    audio.setMusicMode('menu');
    assert.equal(audio.playSfx('click'), false);
    assert.equal(createdContexts, 0);
    assert.equal(schedulerCount, 0);
    assert.equal(audio.getSettings().desiredMusicMode, 'menu');
    assert.equal(audio.getSettings().unlocked, false);

    // First user interaction unlocks and launches queued menu track once
    assert.equal(audio.unlock(), true);
    assert.equal(createdContexts, 1);
    assert.equal(mockCtx.resumeCalls, 1);
    assert.equal(schedulerCount, 1);
    assert.equal(audio.getSettings().activeMusicMode, 'menu');
    assert.ok(mockCtx.oscillators.length > 0);

    audio.destroy();
  });

  it('2. transitions smoothly between menu and gameplay without duplicating music loops', () => {
    const mockCtx = createMockAudioContext();
    let timerCreateCount = 0;
    let timerClearCount = 0;

    const audio = createAudioManager({
      createAudioContext: () => mockCtx,
      storage: createMemoryStorage(),
      setInterval: () => {
        timerCreateCount += 1;
        return timerCreateCount;
      },
      clearInterval: () => {
        timerClearCount += 1;
      },
    });

    audio.setMusicMode('menu');
    audio.unlock();
    assert.equal(timerCreateCount, 1);

    audio.setMusicMode('gameplay');
    assert.equal(audio.getSettings().activeMusicMode, 'gameplay');
    assert.equal(timerCreateCount, 1, 'must reuse existing music scheduler');

    // Repeated gameplay mode calls or switching back to menu never spawns duplicates
    audio.setMusicMode('gameplay');
    audio.setMusicMode('menu');
    audio.setMusicMode('gameplay');
    assert.equal(timerCreateCount, 1);

    audio.destroy();
    assert.equal(timerClearCount, 1);
    assert.equal(mockCtx.closeCalls, 1);
  });

  it('3. controls pause/resume music gain and respects independent volumes + mute persistence', () => {
    const mockCtx = createMockAudioContext();
    const storage = createMemoryStorage();
    let nowMs = 1000;

    const audio = createAudioManager({
      createAudioContext: () => mockCtx,
      storage,
      now: () => nowMs,
      setInterval: () => 1,
      clearInterval: () => {},
    });

    audio.setMusicVolume(0.8);
    audio.setSfxVolume(0.5);
    audio.setMusicMode('gameplay');
    audio.unlock();

    const [masterGain, musicGain, sfxGain] = mockCtx.gains;
    assert.equal(masterGain.gain.value, 1);
    assert.equal(musicGain.gain.value, 0.8);
    assert.equal(sfxGain.gain.value, 0.5);

    // Pause ducks music gain to 0; resume restores musicVolume cleanly
    audio.setPaused(true);
    assert.equal(musicGain.gain.value, 0);
    audio.setPaused(false);
    assert.equal(musicGain.gain.value, 0.8);

    // Independent mute leaves stored volumes intact while zeroing master bus
    audio.toggleMuted();
    assert.equal(masterGain.gain.value, 0);
    assert.equal(audio.playSfx('rotate'), false);

    // Persisted settings survive reload into new manager instance
    const reloaded = createAudioManager({ storage, createAudioContext: () => null });
    assert.deepStrictEqual(
      {
        muted: reloaded.getSettings().muted,
        musicVolume: reloaded.getSettings().musicVolume,
        sfxVolume: reloaded.getSettings().sfxVolume,
      },
      { muted: true, musicVolume: 0.8, sfxVolume: 0.5 }
    );

    audio.setMuted(false);
    nowMs = 2000;
    assert.equal(audio.playSfx('rotate'), true);
    // Cooldown prevents instant duplicate overlap
    nowMs = 2010;
    assert.equal(audio.playSfx('rotate'), false);
    nowMs = 2060;
    assert.equal(audio.playSfx('rotate'), true);

    audio.destroy();
    reloaded.destroy();
  });

  it('4. gracefully degrades in headless environments and corrupted storage', () => {
    const brokenStorage = {
      getItem: () => '{bad json',
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const audio = createAudioManager({ storage: brokenStorage, createAudioContext: () => null });
    assert.doesNotThrow(() => {
      audio.setMusicMode('menu');
      audio.unlock();
      audio.setMuted(true);
      audio.setMusicVolume(0.3);
      audio.setSfxVolume(0.9);
      audio.playSfx('levelComplete');
      audio.destroy();
    });
  });

  it('5. integrates game events, mute/volume UI, pause/resume, and cleanup via bindAudioController', () => {
    const target = createMockEventTarget();
    const doc = createMockEventTarget();
    doc.hidden = false;
    const canvas = createMinimalCanvas();
    const game = initGame(canvas, { target, storage: null });

    const played = [];
    const mockCtx = createMockAudioContext();
    let fakeTime = 1000;
    const baseAudio = createAudioManager({
      createAudioContext: () => mockCtx,
      storage: createMemoryStorage(),
      now: () => fakeTime,
      setInterval: () => 1,
      clearInterval: () => {},
    });
    const audio = {
      ...baseAudio,
      playSfx(name) {
        played.push(name);
        return baseAudio.playSfx(name);
      },
    };

    const muteBtn = {
      id: 'btn-audio-mute',
      textContent: '',
      attrs: {},
      classes: new Set(),
      listeners: new Map(),
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      classList: {
        toggle: (name, force) => (force ? muteBtn.classes.add(name) : muteBtn.classes.delete(name)),
      },
      addEventListener(t, f) {
        if (!this.listeners.has(t)) this.listeners.set(t, new Set());
        this.listeners.get(t).add(f);
      },
      removeEventListener(t, f) {
        this.listeners.get(t)?.delete(f);
      },
      click() {
        for (const f of this.listeners.get('click') ?? []) f({ target: this });
      },
    };
    const musicVolEl = {
      value: '45',
      listeners: new Map(),
      addEventListener(t, f) {
        if (!this.listeners.has(t)) this.listeners.set(t, new Set());
        this.listeners.get(t).add(f);
      },
      removeEventListener(t, f) {
        this.listeners.get(t)?.delete(f);
      },
    };
    const sfxVolEl = {
      value: '65',
      listeners: new Map(),
      addEventListener(t, f) {
        if (!this.listeners.has(t)) this.listeners.set(t, new Set());
        this.listeners.get(t).add(f);
      },
      removeEventListener(t, f) {
        this.listeners.get(t)?.delete(f);
      },
    };

    let menuOpen = true;
    const controller = bindAudioController({
      game,
      audio,
      target,
      doc,
      isMenuActive: () => menuOpen,
      muteButtons: [muteBtn],
      musicVolumeEl: musicVolEl,
      sfxVolumeEl: sfxVolEl,
    });

    assert.equal(audio.getSettings().desiredMusicMode, 'menu');
    assert.equal(audio.getSettings().unlocked, false);

    // First interaction unlocks audio
    target.dispatch('pointerdown');
    assert.equal(audio.getSettings().unlocked, true);
    assert.equal(audio.getSettings().activeMusicMode, 'menu');

    // Entering chamber switches music to gameplay
    menuOpen = false;
    controller.syncAudioMode();
    assert.equal(audio.getSettings().activeMusicMode, 'gameplay');

    // Pausing and resuming pauses/resumes gameplay music
    game.togglePause();
    assert.equal(audio.getSettings().paused, true);
    game.togglePause();
    assert.equal(audio.getSettings().paused, false);

    // Mirror rotation, beam reflection, and Level 1 completion emit expected SFX
    const [, r2] = game.getActiveLevel().reflectors;
    game.selectReflectorAt(r2.x, r2.y);
    for (let i = 0; i < 4 && game.state.status === 'playing'; i += 1) {
      fakeTime += 200;
      game.rotateSelectedReflector(1);
    }
    assert.ok(played.includes('rotate'));
    assert.ok(played.includes('levelComplete'));

    // Cleanup removes all listeners cleanly
    controller.destroy();
    game.destroy();
    assert.equal(target.listenerCount('pointerdown'), 0);
    assert.equal(doc.listenerCount('click'), 0);
    assert.equal(doc.listenerCount('visibilitychange'), 0);
  });

  it('6. verifies audio MIME types in scripts/serve.mjs and audio UI controls in index.html', () => {
    const serveSrc = fs.readFileSync(new URL('../scripts/serve.mjs', import.meta.url), 'utf8');
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.ok(serveSrc.includes("'.mp3': 'audio/mpeg'"));
    assert.ok(serveSrc.includes("'.ogg': 'audio/ogg'"));
    assert.ok(html.includes('id="btn-audio-mute"'));
    assert.ok(html.includes('id="btn-start-audio-mute"'));
    assert.ok(html.includes('id="audio-music-volume"'));
    assert.ok(html.includes('id="audio-sfx-volume"'));
  });
});
