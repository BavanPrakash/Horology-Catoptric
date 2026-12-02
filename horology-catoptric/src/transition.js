export const DEFAULT_TRANSITION_DURATION_MS = 2400;
export const DEFAULT_SWAP_PROGRESS = 0.45;

/**
 * Pure deterministic controller for timed 2–3 second cinematic level transitions
 * driven by the main game animation loop (no independent requestAnimationFrame).
 *
 * @param {{
 *   durationMs?: number,
 *   swapProgress?: number,
 *   setTimer?: typeof setTimeout,
 *   clearTimer?: typeof clearTimeout,
 * }} [options]
 */
export function createLevelTransitionController(options = {}) {
  const durationMs =
    Number.isFinite(options.durationMs) && options.durationMs >= 500
      ? options.durationMs
      : DEFAULT_TRANSITION_DURATION_MS;
  const swapProgress =
    Number.isFinite(options.swapProgress) && options.swapProgress > 0 && options.swapProgress < 1
      ? options.swapProgress
      : DEFAULT_SWAP_PROGRESS;
  const setTimer = options.setTimer ?? globalThis.setTimeout?.bind(globalThis);
  const clearTimer = options.clearTimer ?? globalThis.clearTimeout?.bind(globalThis);

  let active = false;
  let elapsedMs = 0;
  let progress = 0;
  let swapped = false;
  let nextLevelMeta = null;
  let watchdogId = null;
  let callbacks = {};

  function clearWatchdog() {
    if (watchdogId !== null && typeof clearTimer === 'function') {
      clearTimer(watchdogId);
    }
    watchdogId = null;
  }

  function tryMidpointSwap() {
    if (swapped) {
      return;
    }
    swapped = true;
    try {
      callbacks.onMidpointSwap?.(nextLevelMeta);
    } catch (err) {
      callbacks.onError?.(err);
    }
  }

  function finishTransition() {
    if (!active) {
      return false;
    }
    tryMidpointSwap();
    active = false;
    progress = 1;
    elapsedMs = durationMs;
    clearWatchdog();
    const doneCb = callbacks.onComplete;
    const meta = nextLevelMeta;
    callbacks = {};
    try {
      doneCb?.(meta);
    } catch {
      // Ensure caller errors never leave transition stuck active
    }
    return true;
  }

  function start({
    nextLevel = null,
    onMidpointSwap = null,
    onComplete = null,
    onError = null,
  } = {}) {
    if (active) {
      return false;
    }
    active = true;
    elapsedMs = 0;
    progress = 0;
    swapped = false;
    nextLevelMeta = nextLevel ? { ...nextLevel } : null;
    callbacks = { onMidpointSwap, onComplete, onError };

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

    // Clamp single-frame step so one spike doesn't jump past midpoint instantly unless huge
    const clampedMs = Math.min(250, dtSeconds * 1000);
    elapsedMs = Math.min(durationMs, elapsedMs + clampedMs);
    progress = Math.min(1, elapsedMs / durationMs);

    if (progress >= swapProgress && !swapped) {
      tryMidpointSwap();
    }

    if (progress >= 1) {
      finishTransition();
    }

    return getState();
  }

  function skip() {
    if (!active) {
      return false;
    }
    return finishTransition();
  }

  function cancel() {
    clearWatchdog();
    active = false;
    elapsedMs = 0;
    progress = 0;
    swapped = false;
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
        swapped: false,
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

    // Smooth dim envelope peaking around midpoint
    const dimAlpha =
      progress < 0.45
        ? (progress / 0.45) * 0.72
        : Math.max(0, (1 - (progress - 0.45) / 0.55) * 0.72);

    // Golden clockwork flare peaking smoothly across the chamber swap
    const distFromSwap = Math.abs(progress - swapProgress) / 0.32;
    const goldenAlpha = Math.max(0, 1 - distFromSwap) * 0.78;

    // Sweeping pocketwatch hands and accelerated mechanical gears
    const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    const handAngleOffset = eased * Math.PI * 4;
    const gearSpeedMultiplier = 1 + Math.sin(progress * Math.PI) * 9;

    return {
      active: true,
      phase,
      progress,
      elapsedMs,
      durationMs,
      swapped,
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
    skip,
    cancel,
    isActive: () => active,
    getState,
  };
}
