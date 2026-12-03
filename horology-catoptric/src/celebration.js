export const DEFAULT_CELEBRATION_DURATION_MS = 1600;
export const DEFAULT_FINAL_CELEBRATION_DURATION_MS = 2200;

const CONFETTI_PALETTE = Object.freeze([
  '#ffd970', // golden sunlight
  '#fff4c2', // sunlight core
  '#e6c26e', // bright brass
  '#e04f62', // ruby crimson
  '#4fb89a', // verdigris teal
  '#6ba4d9', // celestial azure
  '#d98445', // copper amber
]);

const DARK_FANTASY_PALETTE = Object.freeze([
  '#4de2ff', // arcane cyan
  '#9d6bff', // astral violet
  '#c48aff', // crystal amethyst
  '#e6f7ff', // rune white-blue
  '#58b8ff', // sapphire glow
  '#d9488a', // void crimson
  '#7e72ff', // indigo mist
]);

/**
 * Lightweight deterministic Canvas particle controller for party-popper confetti bursts
 * and golden sparkles on level completion. Uses bounded arrays and retires expired
 * particles automatically without creating duplicate animation loops.
 *
 * @param {{
 *   durationMs?: number,
 *   finalDurationMs?: number,
 *   width?: number,
 *   height?: number,
 *   rng?: () => number,
 *   setTimer?: typeof setTimeout,
 *   clearTimer?: typeof clearTimeout,
 * }} [options]
 */
export function createCelebrationController(options = {}) {
  const defaultDurationMs =
    Number.isFinite(options.durationMs) && options.durationMs >= 400
      ? options.durationMs
      : DEFAULT_CELEBRATION_DURATION_MS;
  const finalDurationMs =
    Number.isFinite(options.finalDurationMs) && options.finalDurationMs >= 400
      ? options.finalDurationMs
      : DEFAULT_FINAL_CELEBRATION_DURATION_MS;
  const defaultWidth = Number.isFinite(options.width) && options.width > 0 ? options.width : 960;
  const defaultHeight = Number.isFinite(options.height) && options.height > 0 ? options.height : 600;
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;
  const setTimer = options.setTimer ?? globalThis.setTimeout?.bind(globalThis);
  const clearTimer = options.clearTimer ?? globalThis.clearTimeout?.bind(globalThis);

  let active = false;
  let isFinal = false;
  let activeTheme = 'steampunk';
  let durationMs = defaultDurationMs;
  let activeHeight = defaultHeight;
  let elapsedMs = 0;
  let progress = 0;
  let particles = [];
  let watchdogId = null;
  let onCompleteCb = null;

  function clearWatchdog() {
    if (watchdogId !== null && typeof clearTimer === 'function') {
      clearTimer(watchdogId);
    }
    watchdogId = null;
  }

  function spawnConfettiParticles({ width, height, scene, final, theme = 'steampunk' }) {
    const palette = theme === 'dark-fantasy' ? DARK_FANTASY_PALETTE : CONFETTI_PALETTE;
    const sparkPrimary = theme === 'dark-fantasy' ? '#4de2ff' : '#ffd970';
    const sparkCore = theme === 'dark-fantasy' ? '#e6f7ff' : '#fff4c2';
    const cx = scene?.viewCx ?? scene?.cx ?? width * 0.5;
    const cy = scene?.viewCy ?? scene?.cy ?? height * 0.54;
    const watchRadius = (scene?.innerRadius ?? 220) * (scene?.watchZoom ?? 1);

    const sideBurstCount = final ? 34 : 18; // per side (left + right party poppers)
    const topShowerCount = final ? 40 : 22;
    const sparkCount = final ? 28 : 14;
    const spawned = [];

    // Left & right party-popper launchers firing upward & inward
    for (const side of [-1, 1]) {
      const originX = Math.max(24, Math.min(width - 24, cx + side * watchRadius * 0.86));
      const originY = Math.min(height - 30, cy + watchRadius * 0.25);
      for (let i = 0; i < sideBurstCount; i += 1) {
        const baseAngle = side === -1 ? -Math.PI * 0.34 : -Math.PI * 0.66;
        const spread = (rng() - 0.5) * 0.72;
        const angle = baseAngle + spread;
        const speed = (final ? 320 : 260) + rng() * 240;
        const life = (final ? 1.85 : 1.35) + rng() * 0.55;
        spawned.push({
          kind: 'paper',
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 340 + rng() * 140,
          drag: 0.985,
          w: 6 + rng() * 5,
          h: 4 + rng() * 4,
          rotation: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 11,
          flutterPhase: rng() * Math.PI * 2,
          flutterSpeed: 7 + rng() * 6,
          color: palette[Math.floor(rng() * palette.length)],
          age: 0,
          maxAge: life,
          alpha: 1,
        });
      }
    }

    // Top-of-screen confetti paper shower
    for (let i = 0; i < topShowerCount; i += 1) {
      const life = (final ? 1.9 : 1.4) + rng() * 0.6;
      spawned.push({
        kind: 'paper',
        x: 48 + rng() * Math.max(100, width - 96),
        y: -14 - rng() * 40,
        vx: (rng() - 0.5) * 95,
        vy: 145 + rng() * 155,
        gravity: 170 + rng() * 90,
        drag: 0.992,
        w: 6 + rng() * 5,
        h: 3.5 + rng() * 3.5,
        rotation: rng() * Math.PI * 2,
        spin: (rng() - 0.5) * 9,
        flutterPhase: rng() * Math.PI * 2,
        flutterSpeed: 6 + rng() * 5,
        color: palette[Math.floor(rng() * palette.length)],
        age: 0,
        maxAge: life,
        alpha: 1,
      });
    }

    // Golden sparkling radial dust motes & starbursts around dial center
    for (let i = 0; i < sparkCount; i += 1) {
      const angle = (i / sparkCount) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const speed = (final ? 150 : 115) + rng() * 175;
      const life = (final ? 1.6 : 1.2) + rng() * 0.55;
      spawned.push({
        kind: 'spark',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 48,
        drag: 0.96,
        radius: (final ? 3.4 : 2.6) + rng() * 2.4,
        twinklePhase: rng() * Math.PI * 2,
        color: i % 3 === 0 ? sparkCore : sparkPrimary,
        age: 0,
        maxAge: life,
        alpha: 1,
      });
    }

    return spawned;
  }

  function finishCelebration() {
    if (!active) {
      return false;
    }
    active = false;
    progress = 1;
    elapsedMs = durationMs;
    clearWatchdog();
    particles = [];
    const cb = onCompleteCb;
    onCompleteCb = null;
    try {
      cb?.({ isFinal });
    } catch {
      // Ensure caller errors cannot leave celebration stuck active
    }
    return true;
  }

  function start({
    final = false,
    theme = 'steampunk',
    scene = null,
    width = defaultWidth,
    height = defaultHeight,
    onComplete = null,
  } = {}) {
    if (active) {
      return false;
    }
    isFinal = Boolean(final);
    activeTheme = theme === 'dark-fantasy' ? 'dark-fantasy' : 'steampunk';
    durationMs = isFinal ? finalDurationMs : defaultDurationMs;
    activeHeight = Number.isFinite(height) && height > 0 ? height : defaultHeight;
    elapsedMs = 0;
    progress = 0;
    active = true;
    onCompleteCb = onComplete;
    particles = spawnConfettiParticles({
      width,
      height,
      scene,
      final: isFinal,
      theme: activeTheme,
    });

    clearWatchdog();
    if (typeof setTimer === 'function') {
      watchdogId = setTimer(() => {
        watchdogId = null;
        if (active) {
          finishCelebration();
        }
      }, durationMs + 700);
    }
    return true;
  }

  function step(dtSeconds) {
    if (!active || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return getState();
    }

    const clampedSeconds = Math.min(0.1, dtSeconds);
    elapsedMs = Math.min(durationMs, elapsedMs + clampedSeconds * 1000);
    progress = Math.min(1, elapsedMs / durationMs);

    const alive = [];
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.age += clampedSeconds;
      if (p.age >= p.maxAge) {
        continue;
      }
      const dragFactor = Math.pow(p.drag, clampedSeconds * 60);
      p.vx *= dragFactor;
      p.vy = p.vy * dragFactor + p.gravity * clampedSeconds;
      p.x += p.vx * clampedSeconds;
      p.y += p.vy * clampedSeconds;
      if (p.y > activeHeight + 48) {
        continue;
      }
      if (p.kind === 'paper') {
        p.rotation += p.spin * clampedSeconds;
        p.flutterPhase += p.flutterSpeed * clampedSeconds;
        p.x += Math.sin(p.flutterPhase) * 28 * clampedSeconds;
      } else {
        p.twinklePhase += 12 * clampedSeconds;
      }
      const remainingRatio = Math.max(0, 1 - p.age / p.maxAge);
      p.alpha = remainingRatio < 0.35 ? remainingRatio / 0.35 : 1;
      alive.push(p);
    }
    particles = alive;

    if (progress >= 1) {
      finishCelebration();
    }

    return getState();
  }

  function cancel() {
    clearWatchdog();
    active = false;
    isFinal = false;
    elapsedMs = 0;
    progress = 0;
    particles = [];
    onCompleteCb = null;
  }

  function getState() {
    if (!active) {
      return {
        active: false,
        isFinal: false,
        progress: 0,
        elapsedMs: 0,
        durationMs,
        burstAlpha: 0,
        particleCount: 0,
        particles: [],
      };
    }

    const burstAlpha = Math.max(0, 1 - progress / 0.45);
    return {
      active: true,
      isFinal,
      theme: activeTheme,
      progress,
      elapsedMs,
      durationMs,
      burstAlpha,
      particleCount: particles.length,
      particles,
    };
  }

  return {
    start,
    step,
    cancel,
    isActive: () => active,
    getState,
  };
}
