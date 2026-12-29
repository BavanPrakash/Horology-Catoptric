import { DEFAULT_WORLD_BOUNDS } from '@/math/collision.js';
import { clamp } from '@/math/vec2.js';

/**
 * Update charge level on solar receivers based on incident beam intensity.
 * @param {Array<object>} receivers
 * @param {Record<string, number>} receiverHits
 * @param {number} dt
 * @returns {boolean} True when every receiver is fully charged.
 */
export function updateReceivers(receivers, receiverHits, dt) {
  let allCharged = receivers.length > 0;

  for (const receiver of receivers) {
    const incoming = receiverHits[receiver.id] ?? 0;
    const minIntensity = receiver.minIntensity ?? 0.3;
    const chargeDuration = receiver.chargeTime ?? 0.65;
    const dischargeDuration = receiver.dischargeTime ?? 0.5;
    const prev = receiver.charge ?? 0;

    if (incoming >= minIntensity) {
      receiver.lit = true;
      receiver.charge = clamp(prev + dt / chargeDuration, 0, 1);
    } else {
      receiver.lit = false;
      receiver.charge = clamp(prev - dt / dischargeDuration, 0, 1);
    }

    if (receiver.charge < 1) {
      allCharged = false;
    }
  }

  return allCharged;
}

/**
 * Clone a level's mutable runtime entities cleanly so resets are deterministic.
 * @param {object} levelDef
 */
export function instantiateLevel(levelDef) {
  return {
    id: levelDef.id,
    title: levelDef.title,
    subtitle: levelDef.subtitle ?? '',
    hint: levelDef.hint ?? '',
    spawn: levelDef.spawn ? { ...levelDef.spawn } : { x: 245, y: 520 },
    bounds: levelDef.bounds ? { ...levelDef.bounds } : { ...DEFAULT_WORLD_BOUNDS },
    emitters: levelDef.emitters.map((e) => ({ ...e })),
    mirrors: levelDef.mirrors.map((m) => ({ ...m })),
    splitters: (levelDef.splitters ?? []).map((s) => ({ ...s })),
    filters: (levelDef.filters ?? []).map((f) => ({ ...f })),
    walls: (levelDef.walls ?? []).map((w) => ({
      ...w,
      p1: { ...w.p1 },
      p2: { ...w.p2 },
    })),
    receivers: levelDef.receivers.map((r) => ({
      ...r,
      charge: 0,
      lit: false,
    })),
    gears: (levelDef.gears ?? []).map((g) => ({
      ...g,
      angle: g.angle ?? 0,
      angularVelocity: 0,
    })),
  };
}
