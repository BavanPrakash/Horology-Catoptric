import { intersectRayCircle, intersectRaySegment, normalizeVec, reflectVector } from './physics.js';
import { intersectRayReceiver } from './receivers.js';
import { intersectRayReflector } from './reflectors.js';

const RAY_EPSILON = 1e-3;
const MIN_INTENSITY = 0.01;

/**
 * Creates a configurable sunlight source descriptor.
 *
 * @param {{
 *   x: number,
 *   y: number,
 *   direction: { x: number, y: number },
 *   maxLength?: number,
 *   maxReflections?: number,
 *   intensity?: number
 * }} config
 */
export function createSunSource({
  x,
  y,
  direction,
  maxLength = 1400,
  maxReflections = 12,
  intensity = 1,
}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Sun source requires finite numeric x and y coordinates.');
  }

  return {
    x,
    y,
    direction: normalizeVec(direction),
    maxLength: Math.max(0, maxLength),
    maxReflections: Math.max(0, Math.floor(maxReflections)),
    intensity: Math.max(0, Math.min(1, intensity)),
  };
}

function findClosestHit(
  origin,
  dir,
  maxT,
  reflectors,
  receivers,
  chamberBounds,
  lastReflectorId,
  occluders = []
) {
  let closest = null;

  for (const reflector of reflectors) {
    if (reflector.id === lastReflectorId) {
      continue;
    }
    const hit = intersectRayReflector(origin, dir, reflector, {
      minT: RAY_EPSILON,
      maxT,
    });
    if (hit && (!closest || hit.t < closest.t)) {
      closest = hit;
    }
  }

  for (const receiver of receivers) {
    const hit = intersectRayReceiver(origin, dir, receiver, {
      minT: RAY_EPSILON,
      maxT,
    });
    if (hit && (!closest || hit.t < closest.t)) {
      closest = hit;
    }
  }

  for (const occluder of occluders) {
    if (!occluder || occluder.active === false || !occluder.a || !occluder.b) {
      continue;
    }
    const hit = intersectRaySegment(origin, dir, occluder.a, occluder.b, {
      minT: RAY_EPSILON,
      maxT,
    });
    if (hit && (!closest || hit.t < closest.t)) {
      closest = { ...hit, kind: 'occluder', occluder };
    }
  }

  if (chamberBounds && chamberBounds.radius > 0) {
    const wallHit = intersectRayCircle(
      origin,
      dir,
      { x: chamberBounds.cx, y: chamberBounds.cy },
      chamberBounds.radius,
      { minT: RAY_EPSILON, maxT }
    );
    if (wallHit && (!closest || wallHit.t < closest.t)) {
      closest = { ...wallHit, kind: 'boundary' };
    }
  }

  return closest;
}

/**
 * Traces a sunbeam from origin along direction, resolving intersections with
 * reflectors, receivers, optional occluders, and optional circular chamber bounds.
 *
 * @param {{
 *   origin: { x: number, y: number },
 *   direction: { x: number, y: number },
 *   maxLength?: number,
 *   maxReflections?: number,
 *   intensity?: number,
 *   reflectors?: Array,
 *   receivers?: Array,
 *   occluders?: Array,
 *   chamberBounds?: { cx: number, cy: number, radius: number } | null
 * }} params
 */
export function traceSunbeam({
  origin,
  direction,
  maxLength = 1400,
  maxReflections = 12,
  intensity = 1,
  reflectors = [],
  receivers = [],
  occluders = [],
  chamberBounds = null,
}) {
  let currentDir = normalizeVec(direction);
  let currentOrigin = { x: origin.x, y: origin.y };
  let remainingLength = Math.max(0, maxLength);
  let currentIntensity = Math.max(0, Math.min(1, intensity));
  const bounceLimit = Math.max(0, Math.floor(maxReflections));

  const segments = [];
  const reflectionPoints = [];
  const illuminatedSet = new Set();

  let reflectionCount = 0;
  let totalLength = 0;
  let terminatedBy = 'maxLength';
  let lastReflectorId = null;

  while (remainingLength > RAY_EPSILON && currentIntensity > MIN_INTENSITY) {
    const hit = findClosestHit(
      currentOrigin,
      currentDir,
      remainingLength,
      reflectors,
      receivers,
      chamberBounds,
      lastReflectorId,
      occluders
    );

    if (!hit) {
      const end = {
        x: currentOrigin.x + currentDir.x * remainingLength,
        y: currentOrigin.y + currentDir.y * remainingLength,
      };
      segments.push({
        start: { ...currentOrigin },
        end,
        intensity: currentIntensity,
        hitType: 'maxLength',
      });
      totalLength += remainingLength;
      terminatedBy = 'maxLength';
      break;
    }

    if (hit.kind === 'boundary') {
      segments.push({
        start: { ...currentOrigin },
        end: hit.point,
        intensity: currentIntensity,
        hitType: 'boundary',
      });
      totalLength += hit.t;
      terminatedBy = 'boundary';
      break;
    }

    if (hit.kind === 'occluder') {
      segments.push({
        start: { ...currentOrigin },
        end: hit.point,
        intensity: currentIntensity,
        hitType: 'occluder',
        targetId: hit.occluder.id,
      });
      totalLength += hit.t;
      terminatedBy = 'occluder';
      break;
    }

    if (hit.kind === 'receiver') {
      segments.push({
        start: { ...currentOrigin },
        end: hit.point,
        intensity: currentIntensity,
        hitType: 'receiver',
        targetId: hit.receiver.id,
      });
      illuminatedSet.add(hit.receiver.id);
      totalLength += hit.t;
      terminatedBy = 'receiver';
      break;
    }

    // Hit a reflector
    segments.push({
      start: { ...currentOrigin },
      end: hit.point,
      intensity: currentIntensity,
      hitType: 'reflector',
      targetId: hit.reflector.id,
    });
    totalLength += hit.t;
    remainingLength -= hit.t;

    if (reflectionCount >= bounceLimit) {
      terminatedBy = 'maxReflections';
      break;
    }

    reflectionPoints.push({
      x: hit.point.x,
      y: hit.point.y,
      normal: hit.normal,
      reflectorId: hit.reflector.id,
    });

    currentDir = reflectVector(currentDir, hit.normal);
    currentIntensity *= hit.reflector.reflectivity ?? 1;
    currentOrigin = { x: hit.point.x, y: hit.point.y };
    lastReflectorId = hit.reflector.id;
    reflectionCount += 1;

    if (remainingLength <= RAY_EPSILON) {
      terminatedBy = 'maxLength';
      break;
    }
    if (currentIntensity <= MIN_INTENSITY) {
      terminatedBy = 'intensity';
      break;
    }
  }

  return {
    segments,
    reflectionPoints,
    illuminatedReceiverIds: [...illuminatedSet],
    totalLength,
    reflectionCount,
    terminatedBy,
  };
}
