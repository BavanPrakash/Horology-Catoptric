import { DEFAULT_WORLD_BOUNDS } from '@/math/collision.js';
import { clamp } from '@/math/vec2.js';
import { createGravityClockState } from './GravityClock.js';
import { createMainspringState } from './MainspringTension.js';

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
 * Update sliding mechanical shutter gates driven by solar receivers OR floor pressure plates.
 * Gates open smoothly when their linked trigger is active and retract when released.
 * @param {Array<object>} gates
 * @param {Array<object>} receivers
 * @param {number} dt
 * @param {Array<object>} [pressurePlates]
 */
export function updateGates(gates, receivers, dt, pressurePlates = []) {
  if (!gates || gates.length === 0) return;
  const receiverById = new Map(receivers.map((r) => [r.id, r]));
  const plateById = new Map((pressurePlates ?? []).map((p) => [p.id, p]));

  for (const gate of gates) {
    let open = false;
    if (gate.drivenBy) {
      const receiver = receiverById.get(gate.drivenBy);
      const plate = plateById.get(gate.drivenBy);
      if (receiver) {
        open = receiver.charge >= (gate.threshold ?? 0.6);
      } else if (plate) {
        open = Boolean(plate.pressed);
      }
    }

    const speed = gate.speed ?? 2.4;
    const target = open ? 1 : 0;
    const prev = gate.openAmount ?? 0;

    if (prev < target) {
      gate.openAmount = clamp(prev + dt * speed, 0, 1);
    } else if (prev > target) {
      gate.openAmount = clamp(prev - dt * speed, 0, 1);
    }
    gate.isOpen = gate.openAmount > 0.92;
  }
}

/**
 * Smoothly pivot remote mechanical mirrors linked to a charged receiver,
 * pressure plate, or vertical gravity polarity (plumb-bob gravity mirrors).
 * @param {Array<object>} mirrors
 * @param {Array<object>} receivers
 * @param {Array<object>} pressurePlates
 * @param {number} dt
 * @param {object | null} [gravity]
 */
export function updatePivotingMirrors(mirrors, receivers, pressurePlates, dt, gravity = null) {
  if (!mirrors || mirrors.length === 0) return;
  const receiverById = new Map((receivers ?? []).map((r) => [r.id, r]));
  const plateById = new Map((pressurePlates ?? []).map((p) => [p.id, p]));

  for (const m of mirrors) {
    if (m.gravityMirror && gravity) {
      const target = gravity.y < 0 ? (m.invertedAngle ?? m.angle) : (m.normalAngle ?? m.angle);
      const speed = m.pivotSpeed ?? 5.2;
      m.angle += (target - m.angle) * Math.min(1, dt * speed);
      continue;
    }

    if (!m.pivotBy || m.activeAngle === undefined || m.restAngle === undefined) continue;
    const r = receiverById.get(m.pivotBy);
    const p = plateById.get(m.pivotBy);
    const active = r ? (r.charge ?? 0) >= (m.pivotThreshold ?? 0.5) : Boolean(p?.pressed);
    const target = active ? m.activeAngle : m.restAngle;
    const speed = m.pivotSpeed ?? 4.5;
    m.angle += (target - m.angle) * Math.min(1, dt * speed);
  }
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
    gravity: levelDef.gravity ? { ...levelDef.gravity } : null,
    environment: levelDef.environment ?? null,
    objectives: levelDef.objectives ?? null,
    mainspring: createMainspringState(levelDef.mainspring),
    gravityClock: createGravityClockState(levelDef.gravityClock),
    emitters: levelDef.emitters.map((e) => ({ ...e })),
    mirrors: levelDef.mirrors.map((m) => ({ ...m })),
    splitters: (levelDef.splitters ?? []).map((s) => ({ ...s })),
    filters: (levelDef.filters ?? []).map((f) => ({ ...f })),
    relays: (levelDef.relays ?? []).map((r) => ({ ...r, lit: false })),
    walls: (levelDef.walls ?? []).map((w) => ({
      ...w,
      p1: { ...w.p1 },
      p2: { ...w.p2 },
    })),
    gates: (levelDef.gates ?? []).map((g) => ({
      ...g,
      p1: { ...g.p1 },
      p2: { ...g.p2 },
      openAmount: 0,
      isOpen: false,
    })),
    pressurePlates: (levelDef.pressurePlates ?? []).map((p) => ({
      ...p,
      pressed: false,
      depressAmount: 0,
    })),
    weights: (levelDef.weights ?? []).map((w) => ({
      ...w,
      vx: 0,
      vy: 0,
      grounded: false,
    })),
    gravityPads: (levelDef.gravityPads ?? []).map((p) => ({
      ...p,
      cooldown: 0,
      pulse: 0,
    })),
    hazards: (levelDef.hazards ?? []).map((h) => ({
      ...h,
      p1: h.p1 ? { ...h.p1 } : undefined,
      p2: h.p2 ? { ...h.p2 } : undefined,
      currentAngle: h.startAngle ?? 0,
      currentX: h.p1?.x ?? 0,
      currentY: h.p1?.y ?? 0,
      phase: 0,
      speedFactor: 0,
      braked: false,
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
    hitElementIds: [],
  };
}
