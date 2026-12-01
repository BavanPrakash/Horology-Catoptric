import { intersectRayCircle } from './physics.js';

/**
 * Creates a solar receiver target descriptor.
 *
 * @param {{
 *   id: string,
 *   x: number,
 *   y: number,
 *   radius?: number,
 *   active?: boolean,
 *   illuminated?: boolean
 * }} config
 */
export function createReceiver({
  id,
  x,
  y,
  radius = 22,
  active = true,
  illuminated = false,
}) {
  if (!id || typeof id !== 'string') {
    throw new Error('Receiver requires a non-empty string id.');
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Receiver requires finite numeric x and y coordinates.');
  }

  return {
    id,
    x,
    y,
    radius,
    active: Boolean(active),
    illuminated: Boolean(illuminated),
  };
}

/**
 * Tests intersection between a 2D ray and an active solar receiver.
 *
 * @param {{ x: number, y: number }} origin
 * @param {{ x: number, y: number }} dir
 * @param {ReturnType<typeof createReceiver>} receiver
 * @param {{ minT?: number, maxT?: number }} [options]
 */
export function intersectRayReceiver(origin, dir, receiver, options = {}) {
  if (!receiver || !receiver.active || receiver.radius <= 0) {
    return null;
  }

  const hit = intersectRayCircle(
    origin,
    dir,
    { x: receiver.x, y: receiver.y },
    receiver.radius,
    options
  );
  if (!hit) {
    return null;
  }

  return {
    ...hit,
    kind: 'receiver',
    receiver,
  };
}

/**
 * Updates each receiver's illuminated state from the traced hit IDs.
 *
 * @param {Array<ReturnType<typeof createReceiver>>} receivers
 * @param {Array<string>} illuminatedReceiverIds
 * @returns {Array<ReturnType<typeof createReceiver>>}
 */
export function applyReceiverIllumination(receivers, illuminatedReceiverIds) {
  const hitSet = new Set(illuminatedReceiverIds ?? []);
  for (const receiver of receivers) {
    receiver.illuminated = Boolean(receiver.active && hitSet.has(receiver.id));
  }
  return receivers;
}
