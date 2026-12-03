import { ADVENTURES, normalizeAdventure } from './state.js';

export const LEVEL_TIME_LIMITS_SECONDS = Object.freeze({
  1: 120,
  2: 180,
  3: 240,
  4: 300,
  5: 360,
});

export const SECRET_CHAMBER_TIME_LIMITS_SECONDS = Object.freeze({
  1: 150,
  2: 180,
  3: 210,
  4: 240,
  5: 270,
});

export const TIMER_LOW_THRESHOLD_SECONDS = 30;
export const TIMER_CRITICAL_THRESHOLD_SECONDS = 10;

/**
 * Returns the frozen countdown map for the given adventure ('main' | 'secret').
 *
 * @param {'main' | 'secret'} [adventure='main']
 * @returns {Readonly<Record<number, number>>}
 */
export function getAdventureTimeLimits(adventure = ADVENTURES.MAIN) {
  return normalizeAdventure(adventure) === ADVENTURES.SECRET
    ? SECRET_CHAMBER_TIME_LIMITS_SECONDS
    : LEVEL_TIME_LIMITS_SECONDS;
}

/**
 * Returns the countdown duration in seconds for a level/chamber within the given adventure.
 * Defaults to Main Adventure so existing callers preserve Levels 1–5 limits.
 *
 * @param {number} levelId
 * @param {'main' | 'secret'} [adventure='main']
 * @returns {number}
 */
export function getLevelTimeLimitSeconds(levelId, adventure = ADVENTURES.MAIN) {
  const limits = getAdventureTimeLimits(adventure);
  return limits[levelId] ?? limits[1];
}

/**
 * Creates a fresh timer configuration object identifying both adventure and chamber.
 *
 * @param {{
 *   adventure?: 'main' | 'secret',
 *   chamberId?: number,
 *   timeLimitSeconds?: number,
 * }} [options]
 */
export function createTimerConfig({
  adventure = ADVENTURES.MAIN,
  chamberId = 1,
  timeLimitSeconds,
} = {}) {
  const normalizedAdventure = normalizeAdventure(adventure);
  const resolvedLimit =
    Number.isFinite(timeLimitSeconds) && timeLimitSeconds > 0
      ? Math.floor(timeLimitSeconds)
      : getLevelTimeLimitSeconds(chamberId, normalizedAdventure);

  return {
    adventure: normalizedAdventure,
    chamberId,
    timeLimitSeconds: resolvedLimit,
    formatted: formatCountdown(resolvedLimit),
    lowThresholdSeconds: TIMER_LOW_THRESHOLD_SECONDS,
    criticalThresholdSeconds: TIMER_CRITICAL_THRESHOLD_SECONDS,
  };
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
