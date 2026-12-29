/**
 * Gravity Clock controller for Horology Catoptric.
 *
 * Periodically flips vertical (oscillating) or rotates cardinal (cyclical)
 * gravity on a crisp, fair horological beat with a 1-second warning telegraph.
 * Can be frozen in place by energizing a linked solar dial (`lockedBy`).
 */

const CARDINAL_DIRS = [
  { x: 0, y: 1 }, // VI — Down
  { x: -1, y: 0 }, // IX — Left
  { x: 0, y: -1 }, // XII — Up
  { x: 1, y: 0 }, // III — Right
];

/**
 * Instantiate runtime state for a chamber's gravity clock.
 * @param {object | null | undefined} def
 */
export function createGravityClockState(def) {
  if (!def) return null;
  return {
    mode: def.mode ?? 'oscillating', // 'oscillating' (↓↔↑) | 'cyclical' (↓←↑→)
    interval: def.interval ?? 4.2,
    magnitude: def.magnitude ?? 980,
    lockedBy: def.lockedBy ?? null,
    lockThreshold: def.lockThreshold ?? 0.5,
    timer: 0,
    progress: 0,
    warning: false,
    locked: false,
    stepIndex: 0,
    shiftCount: 0,
  };
}

/**
 * Advance the gravity clock timer and shift gravity when a beat completes.
 * Returns { shifted: boolean, nextGravity: { x: number, y: number } | null }.
 *
 * @param {object | null} clock
 * @param {object} world
 * @param {Array<object>} receivers
 * @param {number} dt
 */
export function updateGravityClock(clock, world, receivers, dt) {
  if (!clock || !world?.gravity) {
    return { shifted: false, nextGravity: null };
  }

  const locker = clock.lockedBy
    ? receivers.find((r) => r.id === clock.lockedBy)
    : null;
  clock.locked = Boolean(locker && (locker.charge ?? 0) >= clock.lockThreshold);

  if (clock.locked) {
    clock.warning = false;
    return { shifted: false, nextGravity: null };
  }

  clock.timer += dt;
  const remaining = Math.max(0, clock.interval - clock.timer);
  clock.progress = Math.min(1, clock.timer / clock.interval);
  clock.warning = remaining <= 1.0 && remaining > 0;

  if (clock.timer >= clock.interval) {
    clock.timer -= clock.interval;
    clock.progress = clock.timer / clock.interval;
    clock.shiftCount += 1;

    if (clock.mode === 'cyclical') {
      clock.stepIndex = (clock.stepIndex + 1) % CARDINAL_DIRS.length;
      const d = CARDINAL_DIRS[clock.stepIndex];
      world.gravity.x = d.x * clock.magnitude;
      world.gravity.y = d.y * clock.magnitude;
    } else {
      world.gravity.x = 0;
      world.gravity.y = world.gravity.y >= 0 ? -clock.magnitude : clock.magnitude;
      clock.stepIndex = world.gravity.y >= 0 ? 0 : 2;
    }

    return { shifted: true, nextGravity: { ...world.gravity } };
  }

  return { shifted: false, nextGravity: null };
}
