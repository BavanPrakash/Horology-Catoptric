/**
 * Slipping Mainspring Tension System.
 *
 * Models a watchmaker's slipping bridle mainspring:
 *  - Tension winds gradually during play (slower or bleeding off when stabilized by a solar dial).
 *  - Reaching 1.0 triggers a brief `slip` burst that accelerates unbraked hazards before unwinding.
 *  - Never erases player progress; creates dynamic, readable horological rhythm!
 */
import { clamp } from '@/math/vec2.js';

/**
 * Instantiate runtime state for a chamber's slipping mainspring config.
 * @param {object | null | undefined} def
 */
export function createMainspringState(def) {
  if (!def) return null;
  return {
    tension: def.initialTension ?? 0.15,
    windRate: def.windRate ?? 0.12,
    unwindRate: def.unwindRate ?? 0.36,
    slipDuration: def.slipDuration ?? 1.5,
    speedBoost: def.speedBoost ?? 1.65,
    stabilizedBy: def.stabilizedBy ?? null,
    slipTimer: 0,
    slipping: false,
    stabilized: false,
    slipCount: 0,
  };
}

/**
 * Advance mainspring tension and detect slip events.
 * Returns { slipped: boolean, speedMultiplier: number }.
 *
 * @param {object | null} spring
 * @param {Array<object>} receivers
 * @param {number} dt
 */
export function updateMainspring(spring, receivers, dt) {
  if (!spring) return { slipped: false, speedMultiplier: 1 };

  const stabReceiver = spring.stabilizedBy
    ? receivers.find((r) => r.id === spring.stabilizedBy)
    : null;
  spring.stabilized = Boolean(stabReceiver && (stabReceiver.charge ?? 0) >= 0.5);

  let slipped = false;

  if (spring.slipTimer > 0) {
    spring.slipTimer = Math.max(0, spring.slipTimer - dt);
    spring.tension = clamp(spring.tension - dt * spring.unwindRate, 0.2, 1);
    spring.slipping = spring.slipTimer > 0;
  } else if (spring.stabilized) {
    spring.tension = clamp(spring.tension - dt * spring.unwindRate * 0.75, 0, 1);
    spring.slipping = false;
  } else {
    spring.tension = clamp(spring.tension + dt * spring.windRate, 0, 1);
    if (spring.tension >= 1) {
      spring.slipTimer = spring.slipDuration;
      spring.slipping = true;
      spring.slipCount += 1;
      slipped = true;
    }
  }

  return {
    slipped,
    speedMultiplier: spring.slipping ? spring.speedBoost : 1,
  };
}
