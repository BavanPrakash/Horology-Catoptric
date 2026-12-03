export const AUDIO_STORAGE_KEY = 'horology-catoptric-audio-v1';

const DEFAULT_SETTINGS = Object.freeze({
  muted: false,
  musicVolume: 0.45,
  sfxVolume: 0.65,
});

const SFX_COOLDOWN_MS = Object.freeze({
  click: 45,
  rotate: 45,
  reflect: 85,
  escapement: 80,
  gravity: 140,
  collision: 180,
  timeout: 300,
  levelComplete: 250,
  gameComplete: 300,
  relic: 150,
  hiddenEnding: 400,
});

const MENU_MOTIF = [392.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 523.25];
const GAMEPLAY_MOTIF = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63];
const SECRET_MENU_MOTIF = [220.0, 261.63, 329.63, 392.0, 329.63, 293.66, 261.63, 246.94];
const SECRET_GAMEPLAY_MOTIF = [196.0, 233.08, 293.66, 349.23, 392.0, 349.23, 293.66, 261.63];

function clampUnit(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(1, Math.max(0, num));
}

function getSafeStorage(customStorage) {
  if (customStorage !== undefined) {
    return customStorage;
  }
  try {
    if (
      typeof globalThis.localStorage !== 'undefined' &&
      typeof globalThis.localStorage.getItem === 'function' &&
      typeof globalThis.localStorage.setItem === 'function'
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function loadSettings(storage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = storage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_SETTINGS };
    }
    return {
      muted: Boolean(parsed.muted),
      musicVolume: clampUnit(parsed.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clampUnit(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Creates a self-contained Web Audio manager with autoplay unlock queueing,
 * smooth menu/gameplay music transitions, pause/resume control, SFX cooldowns,
 * independent music/SFX volume controls, mute toggle, and localStorage persistence.
 *
 * @param {{
 *   createAudioContext?: () => AudioContext | null,
 *   storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
 *   now?: () => number,
 *   setInterval?: typeof setInterval,
 *   clearInterval?: typeof clearInterval,
 * }} [options]
 */
export function createAudioManager(options = {}) {
  const storage = getSafeStorage(options.storage);
  const now = options.now ?? (() => Date.now());
  const scheduleInterval = options.setInterval ?? globalThis.setInterval?.bind(globalThis);
  const cancelInterval = options.clearInterval ?? globalThis.clearInterval?.bind(globalThis);
  const createAudioContext =
    options.createAudioContext ??
    (() => {
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      return typeof Ctx === 'function' ? new Ctx() : null;
    });

  const settings = loadSettings(storage);
  const sfxLastPlayedAt = new Map();
  const settingsListeners = new Set();

  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let unlocked = false;
  let destroyed = false;
  let paused = false;
  let desiredMusicMode = 'none';
  let activeMusicMode = 'none';
  let musicTimerId = null;
  let musicStep = 0;

  function persistSettings() {
    if (!storage || typeof storage.setItem !== 'function') {
      return;
    }
    try {
      storage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ ...settings }));
    } catch {
      // Ignore restricted storage quotas gracefully
    }
  }

  function notifySettings() {
    const snap = getSettings();
    for (const listener of [...settingsListeners]) {
      listener(snap);
    }
  }

  function applyGainValues(fadeSeconds = 0.14) {
    if (!ctx || !masterGain || !musicGain || !sfxGain) {
      return;
    }
    const t = ctx.currentTime ?? 0;
    const masterTarget = settings.muted ? 0 : 1;
    const effectiveMusicTarget =
      activeMusicMode === 'none' || paused ? 0 : settings.musicVolume;

    setGainSmooth(masterGain.gain, masterTarget, t, 0.04);
    setGainSmooth(musicGain.gain, effectiveMusicTarget, t, fadeSeconds);
    setGainSmooth(sfxGain.gain, settings.sfxVolume, t, 0.04);
  }

  function setGainSmooth(param, target, startTime, durationSec) {
    if (!param) {
      return;
    }
    if (
      typeof param.cancelScheduledValues === 'function' &&
      typeof param.linearRampToValueAtTime === 'function' &&
      typeof param.setValueAtTime === 'function'
    ) {
      const current = typeof param.value === 'number' ? param.value : target;
      param.cancelScheduledValues(startTime);
      param.setValueAtTime(current, startTime);
      param.linearRampToValueAtTime(target, startTime + Math.max(0.01, durationSec));
    } else {
      param.value = target;
    }
  }

  function ensureContext() {
    if (destroyed || ctx) {
      return ctx;
    }
    const instance = createAudioContext();
    if (!instance || typeof instance.createGain !== 'function') {
      return null;
    }
    ctx = instance;
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();

    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    masterGain.gain.value = settings.muted ? 0 : 1;
    musicGain.gain.value = 0;
    sfxGain.gain.value = settings.sfxVolume;
    return ctx;
  }

  function playTone({
    destination,
    type = 'sine',
    frequency = 440,
    endFrequency = null,
    startOffset = 0,
    duration = 0.15,
    peakGain = 0.12,
    attack = 0.008,
  }) {
    if (!ctx || !destination || typeof ctx.createOscillator !== 'function') {
      return;
    }
    const t0 = (ctx.currentTime ?? 0) + startOffset;
    const tEnd = t0 + Math.max(0.02, duration);

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t0);
    if (typeof endFrequency === 'number' && typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), tEnd);
    }

    env.gain.setValueAtTime(0.0001, t0);
    if (typeof env.gain.linearRampToValueAtTime === 'function') {
      env.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), t0 + attack);
    }
    if (typeof env.gain.exponentialRampToValueAtTime === 'function') {
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);
    }

    osc.connect(env);
    env.connect(destination);
    osc.onended = () => {
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
    };

    osc.start(t0);
    osc.stop(tEnd + 0.01);
  }

  function scheduleMusicBeat() {
    if (
      destroyed ||
      !unlocked ||
      paused ||
      settings.muted ||
      settings.musicVolume <= 0 ||
      activeMusicMode === 'none' ||
      !ctx ||
      ctx.state === 'suspended'
    ) {
      return;
    }

    if (activeMusicMode === 'menu') {
      const note = MENU_MOTIF[musicStep % MENU_MOTIF.length];
      playTone({
        destination: musicGain,
        type: 'triangle',
        frequency: note,
        duration: 0.42,
        peakGain: 0.075,
        attack: 0.025,
      });
      if (musicStep % 2 === 0) {
        playTone({
          destination: musicGain,
          type: 'sine',
          frequency: note * 0.5,
          duration: 0.65,
          peakGain: 0.045,
          attack: 0.04,
        });
      }
      // Subtle antique watch escapement tick on offbeats
      playTone({
        destination: musicGain,
        type: 'square',
        frequency: musicStep % 2 === 0 ? 1560 : 1240,
        endFrequency: 780,
        duration: 0.022,
        peakGain: 0.015,
        attack: 0.002,
      });
    } else if (activeMusicMode === 'gameplay') {
      const note = GAMEPLAY_MOTIF[musicStep % GAMEPLAY_MOTIF.length];
      playTone({
        destination: musicGain,
        type: 'sine',
        frequency: note,
        duration: 0.36,
        peakGain: 0.068,
        attack: 0.02,
      });
      if (musicStep % 4 === 0) {
        playTone({
          destination: musicGain,
          type: 'triangle',
          frequency: 146.83,
          duration: 1.1,
          peakGain: 0.055,
          attack: 0.06,
        });
      }
      // Crisp pendulum pulse
      playTone({
        destination: musicGain,
        type: 'triangle',
        frequency: musicStep % 2 === 0 ? 1120 : 940,
        endFrequency: 520,
        duration: 0.024,
        peakGain: 0.02,
        attack: 0.002,
      });
    } else if (activeMusicMode === 'secret-menu' || activeMusicMode === 'secret-gameplay') {
      const motif =
        activeMusicMode === 'secret-menu' ? SECRET_MENU_MOTIF : SECRET_GAMEPLAY_MOTIF;
      const note = motif[musicStep % motif.length];
      playTone({
        destination: musicGain,
        type: 'sine',
        frequency: note,
        duration: 0.56,
        peakGain: 0.068,
        attack: 0.04,
      });
      if (musicStep % 4 === 0) {
        playTone({
          destination: musicGain,
          type: 'triangle',
          frequency: activeMusicMode === 'secret-menu' ? 110.0 : 98.0,
          duration: 1.4,
          peakGain: 0.052,
          attack: 0.08,
        });
      }
      if (musicStep % 2 === 1) {
        playTone({
          destination: musicGain,
          type: 'sine',
          frequency: note * 2,
          duration: 0.28,
          peakGain: 0.022,
          attack: 0.02,
        });
      }
    }

    musicStep = (musicStep + 1) % 64;
  }

  function ensureMusicScheduler() {
    if (destroyed || musicTimerId !== null || typeof scheduleInterval !== 'function') {
      return;
    }
    musicTimerId = scheduleInterval(scheduleMusicBeat, 440);
  }

  function stopMusicScheduler() {
    if (musicTimerId !== null && typeof cancelInterval === 'function') {
      cancelInterval(musicTimerId);
    }
    musicTimerId = null;
  }

  function syncMusicPlayback() {
    if (destroyed || !unlocked) {
      return;
    }
    const audio = ensureContext();
    if (!audio) {
      return;
    }

    if (desiredMusicMode !== activeMusicMode) {
      activeMusicMode = desiredMusicMode;
      musicStep = 0;
    }

    if (activeMusicMode === 'none') {
      applyGainValues(0.2);
      stopMusicScheduler();
      return;
    }

    ensureMusicScheduler();
    applyGainValues(0.28);
  }

  function unlock() {
    if (destroyed) {
      return false;
    }
    unlocked = true;
    const audio = ensureContext();
    if (audio && audio.state === 'suspended' && typeof audio.resume === 'function') {
      Promise.resolve(audio.resume()).catch(() => {});
    }
    syncMusicPlayback();
    if (desiredMusicMode !== 'none' && !paused) {
      scheduleMusicBeat();
    }
    return Boolean(audio);
  }

  function setMusicMode(mode) {
    if (destroyed) {
      return;
    }
    if (
      mode !== 'none' &&
      mode !== 'menu' &&
      mode !== 'gameplay' &&
      mode !== 'secret-menu' &&
      mode !== 'secret-gameplay'
    ) {
      return;
    }
    desiredMusicMode = mode;
    if (unlocked) {
      const changed = activeMusicMode !== desiredMusicMode;
      syncMusicPlayback();
      if (changed && desiredMusicMode !== 'none' && !paused) {
        scheduleMusicBeat();
      }
    }
  }

  function setPaused(nextPaused) {
    const normalized = Boolean(nextPaused);
    if (paused === normalized) {
      return;
    }
    paused = normalized;
    if (unlocked) {
      applyGainValues(0.18);
    }
  }

  function playSfx(name) {
    if (destroyed || !unlocked || settings.muted || settings.sfxVolume <= 0) {
      return false;
    }
    const audio = ensureContext();
    if (!audio || !sfxGain) {
      return false;
    }
    if (audio.state === 'suspended' && typeof audio.resume === 'function') {
      Promise.resolve(audio.resume()).catch(() => {});
    }

    const currentMs = now();
    const cooldown = SFX_COOLDOWN_MS[name] ?? 50;
    const lastPlayed = sfxLastPlayedAt.get(name) ?? -Infinity;
    if (currentMs - lastPlayed < cooldown) {
      return false;
    }
    sfxLastPlayedAt.set(name, currentMs);

    switch (name) {
      case 'click':
        playTone({ destination: sfxGain, type: 'triangle', frequency: 880, endFrequency: 620, duration: 0.045, peakGain: 0.14 });
        return true;
      case 'rotate':
        playTone({ destination: sfxGain, type: 'square', frequency: 740, endFrequency: 980, duration: 0.055, peakGain: 0.08 });
        playTone({ destination: sfxGain, type: 'triangle', frequency: 420, duration: 0.05, peakGain: 0.1 });
        return true;
      case 'reflect':
        playTone({ destination: sfxGain, type: 'sine', frequency: 1046.5, endFrequency: 1318.5, duration: 0.16, peakGain: 0.13 });
        playTone({ destination: sfxGain, type: 'sine', frequency: 1567.98, startOffset: 0.04, duration: 0.18, peakGain: 0.09 });
        return true;
      case 'escapement':
        playTone({ destination: sfxGain, type: 'triangle', frequency: 520, endFrequency: 780, duration: 0.08, peakGain: 0.14 });
        playTone({ destination: sfxGain, type: 'square', frequency: 1180, startOffset: 0.035, duration: 0.045, peakGain: 0.07 });
        return true;
      case 'gravity':
        playTone({ destination: sfxGain, type: 'sawtooth', frequency: 196, endFrequency: 293.66, duration: 0.28, peakGain: 0.085, attack: 0.03 });
        playTone({ destination: sfxGain, type: 'triangle', frequency: 392, startOffset: 0.04, duration: 0.24, peakGain: 0.12 });
        return true;
      case 'collision':
        playTone({ destination: sfxGain, type: 'sawtooth', frequency: 240, endFrequency: 82, duration: 0.26, peakGain: 0.16 });
        playTone({ destination: sfxGain, type: 'square', frequency: 165, endFrequency: 68, duration: 0.22, peakGain: 0.1 });
        return true;
      case 'timeout':
        playTone({ destination: sfxGain, type: 'triangle', frequency: 293.66, endFrequency: 220, duration: 0.24, peakGain: 0.16 });
        playTone({ destination: sfxGain, type: 'sine', frequency: 196, endFrequency: 130.81, startOffset: 0.14, duration: 0.36, peakGain: 0.15 });
        return true;
      case 'levelComplete':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          playTone({
            destination: sfxGain,
            type: 'triangle',
            frequency: freq,
            startOffset: idx * 0.075,
            duration: 0.32,
            peakGain: 0.14,
          });
        });
        return true;
      case 'gameComplete':
        [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((freq, idx) => {
          playTone({
            destination: sfxGain,
            type: idx % 2 === 0 ? 'triangle' : 'sine',
            frequency: freq,
            startOffset: idx * 0.085,
            duration: idx === 5 ? 0.65 : 0.36,
            peakGain: 0.15,
          });
        });
        return true;
      case 'relic':
        [587.33, 880, 1174.66, 1479.98].forEach((freq, idx) => {
          playTone({
            destination: sfxGain,
            type: idx % 2 === 0 ? 'sine' : 'triangle',
            frequency: freq,
            startOffset: idx * 0.065,
            duration: idx === 3 ? 0.48 : 0.24,
            peakGain: 0.125,
          });
        });
        return true;
      case 'hiddenEnding':
        [392.0, 493.88, 587.33, 739.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
          playTone({
            destination: sfxGain,
            type: idx % 2 === 0 ? 'triangle' : 'sine',
            frequency: freq,
            startOffset: idx * 0.095,
            duration: idx === 6 ? 0.9 : 0.44,
            peakGain: 0.145,
          });
        });
        return true;
      default:
        return false;
    }
  }

  function setMuted(nextMuted) {
    settings.muted = Boolean(nextMuted);
    applyGainValues(0.06);
    persistSettings();
    notifySettings();
    return settings.muted;
  }

  function toggleMuted() {
    return setMuted(!settings.muted);
  }

  function setMusicVolume(volume) {
    settings.musicVolume = clampUnit(volume, settings.musicVolume);
    applyGainValues(0.08);
    persistSettings();
    notifySettings();
    return settings.musicVolume;
  }

  function setSfxVolume(volume) {
    settings.sfxVolume = clampUnit(volume, settings.sfxVolume);
    applyGainValues(0.06);
    persistSettings();
    notifySettings();
    return settings.sfxVolume;
  }

  function handleVisibilityChange(isHidden) {
    if (!ctx) {
      return;
    }
    if (isHidden) {
      if (typeof ctx.suspend === 'function' && ctx.state === 'running') {
        Promise.resolve(ctx.suspend()).catch(() => {});
      }
    } else if (unlocked && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
      Promise.resolve(ctx.resume()).catch(() => {});
    }
  }

  function onSettingsChange(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    settingsListeners.add(listener);
    return () => settingsListeners.delete(listener);
  }

  function getSettings() {
    return {
      muted: settings.muted,
      musicVolume: settings.musicVolume,
      sfxVolume: settings.sfxVolume,
      unlocked,
      paused,
      desiredMusicMode,
      activeMusicMode,
      hasActiveScheduler: musicTimerId !== null,
    };
  }

  function destroy() {
    if (destroyed) {
      return;
    }
    destroyed = true;
    stopMusicScheduler();
    settingsListeners.clear();
    sfxLastPlayedAt.clear();
    if (ctx && typeof ctx.close === 'function') {
      Promise.resolve(ctx.close()).catch(() => {});
    }
    ctx = null;
    masterGain = null;
    musicGain = null;
    sfxGain = null;
  }

  return {
    unlock,
    setMusicMode,
    setPaused,
    playSfx,
    setMuted,
    toggleMuted,
    setMusicVolume,
    setSfxVolume,
    handleVisibilityChange,
    onSettingsChange,
    getSettings,
    destroy,
  };
}
