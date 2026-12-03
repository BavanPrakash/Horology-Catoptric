export const DEFAULT_TRANSITION_DURATION_MS = 2400;

/**
 * Pure deterministic controller for timed 2–3 second mandatory cinematic transitions
 * driven by the main game animation loop (no independent requestAnimationFrame).
 *
 * @param {{
 *   durationMs?: number,
 *   setTimer?: typeof setTimeout,
 *   clearTimer?: typeof clearTimeout,
 * }} [options]
 */
export function createLevelTransitionController(options = {}) {
  const durationMs =
    Number.isFinite(options.durationMs) && options.durationMs >= 500
      ? options.durationMs
      : DEFAULT_TRANSITION_DURATION_MS;
  const setTimer = options.setTimer ?? globalThis.setTimeout?.bind(globalThis);
  const clearTimer = options.clearTimer ?? globalThis.clearTimeout?.bind(globalThis);

  let active = false;
  let activeTheme = 'steampunk';
  let elapsedMs = 0;
  let progress = 0;
  let completedSwap = false;
  let nextLevelMeta = null;
  let watchdogId = null;
  let callbacks = {};

  function clearWatchdog() {
    if (watchdogId !== null && typeof clearTimer === 'function') {
      clearTimer(watchdogId);
    }
    watchdogId = null;
  }

  function finishTransition() {
    if (!active) {
      return false;
    }
    active = false;
    progress = 1;
    elapsedMs = durationMs;
    clearWatchdog();

    const meta = nextLevelMeta;
    const onCompleteCb = callbacks.onComplete;
    const onErrorCb = callbacks.onError;
    callbacks = {};

    if (!completedSwap) {
      completedSwap = true;
      try {
        onCompleteCb?.(meta);
      } catch (err) {
        onErrorCb?.(err);
      }
    }
    return true;
  }

  function start({
    nextLevel = null,
    theme = 'steampunk',
    onComplete = null,
    onError = null,
  } = {}) {
    if (active) {
      return false;
    }
    active = true;
    activeTheme = theme === 'dark-fantasy' ? 'dark-fantasy' : 'steampunk';
    elapsedMs = 0;
    progress = 0;
    completedSwap = false;
    nextLevelMeta = nextLevel ? { ...nextLevel } : null;
    callbacks = { onComplete, onError };

    clearWatchdog();
    if (typeof setTimer === 'function') {
      watchdogId = setTimer(() => {
        watchdogId = null;
        if (active) {
          finishTransition();
        }
      }, durationMs + 800);
    }
    return true;
  }

  function step(dtSeconds) {
    if (!active || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
      return getState();
    }

    const clampedMs = Math.min(250, dtSeconds * 1000);
    elapsedMs = Math.min(durationMs, elapsedMs + clampedMs);
    progress = Math.min(1, elapsedMs / durationMs);

    if (progress >= 1) {
      finishTransition();
    }

    return getState();
  }

  function cancel() {
    clearWatchdog();
    active = false;
    elapsedMs = 0;
    progress = 0;
    completedSwap = false;
    nextLevelMeta = null;
    callbacks = {};
  }

  function getState() {
    if (!active) {
      return {
        active: false,
        phase: 'idle',
        progress: 0,
        elapsedMs: 0,
        durationMs,
        dimAlpha: 0,
        goldenAlpha: 0,
        handAngleOffset: 0,
        gearSpeedMultiplier: 1,
        nextLevel: null,
      };
    }

    let phase = 'reveal';
    if (progress < 0.35) {
      phase = 'dim';
    } else if (progress < 0.72) {
      phase = 'bridge';
    }

    // Symmetrical smooth dim & golden clockwork glow peaking across the animation
    const arcEnvelope = Math.sin(progress * Math.PI);
    const dimAlpha = arcEnvelope * 0.72;
    const goldenAlpha = arcEnvelope * 0.78;

    // Sweeping pocketwatch hands and accelerated mechanical gears
    const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    const handAngleOffset = eased * Math.PI * 4;
    const gearSpeedMultiplier = 1 + arcEnvelope * 9;

    return {
      active: true,
      theme: activeTheme,
      phase,
      progress,
      elapsedMs,
      durationMs,
      dimAlpha,
      goldenAlpha,
      handAngleOffset,
      gearSpeedMultiplier,
      nextLevel: nextLevelMeta ? { ...nextLevelMeta } : null,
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
