export const GAME_MODES = Object.freeze({
  CLASSIC: 'classic',
  TIMED: 'timed',
});

export const LEVEL_TIME_LIMITS_SECONDS = Object.freeze({
  1: 120,
  2: 180,
  3: 240,
  4: 300,
  5: 360,
});

export const TIMER_LOW_THRESHOLD_SECONDS = 30;
export const TIMER_CRITICAL_THRESHOLD_SECONDS = 10;

/**
 * Normalizes a game mode string to 'classic' or 'timed'.
 *
 * @param {string} mode
 * @returns {'classic' | 'timed'}
 */
export function normalizeGameMode(mode) {
  return mode === GAME_MODES.TIMED ? GAME_MODES.TIMED : GAME_MODES.CLASSIC;
}

/**
 * Returns the confirmed Time Challenge duration in seconds for levels 1–5.
 *
 * @param {number} levelId
 * @returns {number}
 */
export function getLevelTimeLimitSeconds(levelId) {
  return LEVEL_TIME_LIMITS_SECONDS[levelId] ?? LEVEL_TIME_LIMITS_SECONDS[1];
}

/**
 * Formats remaining seconds as MM:SS, clamping negatives to 00:00 and using ceiling
 * so 00:00 appears only when the timer has expired.
 *
 * @param {number | null | undefined} seconds
 * @returns {string}
 */
export function formatCountdown(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '00:00';
  }
  const totalSeconds = Math.ceil(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes warning tier ('normal' | 'warning' | 'critical') from remaining seconds.
 *
 * @param {number | null | undefined} seconds
 * @returns {'normal' | 'warning' | 'critical'}
 */
export function getTimerWarningLevel(seconds) {
  if (!Number.isFinite(seconds)) {
    return 'normal';
  }
  if (seconds <= TIMER_CRITICAL_THRESHOLD_SECONDS) {
    return 'critical';
  }
  if (seconds <= TIMER_LOW_THRESHOLD_SECONDS) {
    return 'warning';
  }
  return 'normal';
}
