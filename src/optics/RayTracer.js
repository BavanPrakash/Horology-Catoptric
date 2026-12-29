import { OPTICS } from '@/core/constants.js';
import {
  intersectRayCircle,
  intersectRaySegment,
  segmentEndpoints,
} from '@/math/geometry.js';
import { getSweeperSegment } from '@/mechanics/HazardSystem.js';
import { add, dot, fromAngle, normalize, reflect, scale } from '@/math/vec2.js';
import { createBeamSegment } from './LightBeam.js';

/**
 * Compute live segment endpoints for a sliding mechanical shutter/gate.
 * When `openAmount` increases from 0 (closed) to 1 (open), the gate retracts toward `p1`.
 * @param {object} gate
 */
export function getGateSegment(gate) {
  const closedRatio = Math.max(0, Math.min(1, 1 - (gate.openAmount ?? 0)));
  const p1 = gate.p1;
  const p2 = {
    x: p1.x + (gate.p2.x - p1.x) * closedRatio,
    y: p1.y + (gate.p2.y - p1.y) * closedRatio,
  };
  return {
    p1,
    p2,
    closedRatio,
    enabled: closedRatio > 0.08,
  };
}

/**
 * Pure catoptric 2D ray tracer supporting:
 * - double-sided or single-sided flat brass mirrors & fixed reflectors
 * - half-silvered crystal beam splitters (50% reflected / 50% transmitted)
 * - optical filters (recolor transmitted beam)
 * - walls / absorbers and sliding mechanical shutter gates
 * - circular solar receivers (collect incident light energy with optional color matching)
 */
export class RayTracer {
  /**
   * @param {object} [options]
   * @param {number} [options.maxBounces]
   * @param {number} [options.maxSegments]
   * @param {number} [options.defaultLength]
   */
  constructor({
    maxBounces = OPTICS.MAX_BOUNCES,
    maxSegments = OPTICS.MAX_SEGMENTS,
    defaultLength = OPTICS.DEFAULT_RAY_LENGTH,
  } = {}) {
    this.maxBounces = maxBounces;
    this.maxSegments = maxSegments;
    this.defaultLength = defaultLength;
  }

  /**
   * Trace all emitters against the level's optical and mechanical elements.
   * @param {object} scene
   * @returns {{ segments: Array<object>, receiverHits: Record<string, number>, hitElementIds: string[] }}
   */
  trace(scene) {
    const segments = [];
    /** @type {Record<string, number>} */
    const receiverHits = {};
    /** @type {Set<string>} */
    const hitElementIds = new Set();

    const receivers = scene.receivers ?? [];
    for (const r of receivers) {
      receiverHits[r.id] = 0;
    }

    /** @type {Array<{origin: {x:number,y:number}, dir: {x:number,y:number}, color: string, intensity: number, depth: number}>} */
    const queue = (scene.emitters ?? [])
      .filter((e) => e.active !== false)
      .map((e) => ({
        origin: { x: e.x, y: e.y },
        dir: normalize(fromAngle(e.angle)),
        color: e.color ?? '#ffcb57',
        intensity: e.intensity ?? 1,
        depth: 0,
      }));

    // Track activated optical relays so chained repeaters fire once per trace (loop-safe)
    const firedRelays = new Set();

    while (queue.length > 0 && segments.length < this.maxSegments) {
      const ray = queue.shift();
      if (ray.intensity < OPTICS.MIN_INTENSITY || ray.depth > this.maxBounces) {
        continue;
      }

      const hit = this._findClosestHit(ray.origin, ray.dir, scene);
      if (!hit) {
        segments.push(
          createBeamSegment({
            start: ray.origin,
            end: add(ray.origin, scale(ray.dir, this.defaultLength)),
            dir: ray.dir,
            color: ray.color,
            intensity: ray.intensity,
            depth: ray.depth,
          })
        );
        continue;
      }

      if (hit.element?.id) {
        hitElementIds.add(hit.element.id);
      }

      segments.push(
        createBeamSegment({
          start: ray.origin,
          end: hit.point,
          dir: ray.dir,
          color: ray.color,
          intensity: ray.intensity,
          depth: ray.depth,
          hitId: hit.element.id,
          hitType: hit.type,
        })
      );

      if (hit.type === 'receiver') {
        const matchesColor =
          !hit.element.requiredColor || hit.element.requiredColor === ray.color;
        if (matchesColor) {
          receiverHits[hit.element.id] = (receiverHits[hit.element.id] ?? 0) + ray.intensity;
        }
        continue;
      }

      if (hit.type === 'relay') {
        const matchesColor =
          !hit.element.requiredColor || hit.element.requiredColor === ray.color;
        if (matchesColor && !firedRelays.has(hit.element.id)) {
          firedRelays.add(hit.element.id);
          hit.element.lit = true;
          const outDir = normalize(fromAngle(hit.element.outputAngle ?? 0));
          const offset = (hit.element.radius ?? 22) + OPTICS.EPSILON * 20;
          queue.push({
            origin: add({ x: hit.element.x, y: hit.element.y }, scale(outDir, offset)),
            dir: outDir,
            color: hit.element.outputColor ?? ray.color,
            intensity: hit.element.outputIntensity ?? 1,
            depth: ray.depth + 1,
          });
        }
        continue;
      }

      if (hit.type === 'wall' || hit.type === 'gate') {
        continue;
      }

      const nudgeOrigin = (dir) => add(hit.point, scale(dir, OPTICS.EPSILON * 12));

      if (hit.type === 'mirror') {
        // Optional single-sided mirror reflects only on its silvered front face
        if (hit.element.singleSided) {
          const frontAngle = hit.element.frontAngle ?? hit.element.angle - Math.PI / 2;
          const frontNormal = fromAngle(frontAngle);
          // Front face reflects incoming rays travelling opposite the front normal
          if (dot(ray.dir, frontNormal) >= 0) {
            continue;
          }
        }

        const reflectedDir = reflect(ray.dir, hit.normal);
        const reflectivity = hit.element.reflectivity ?? 0.98;
        queue.push({
          origin: nudgeOrigin(reflectedDir),
          dir: reflectedDir,
          color: ray.color,
          intensity: ray.intensity * reflectivity,
          depth: ray.depth + 1,
        });
      } else if (hit.type === 'splitter') {
        const reflectedDir = reflect(ray.dir, hit.normal);
        const splitIntensity = ray.intensity * (hit.element.splitRatio ?? 0.5);
        const transmitIntensity = ray.intensity * (1 - (hit.element.splitRatio ?? 0.5));
        queue.push({
          origin: nudgeOrigin(reflectedDir),
          dir: reflectedDir,
          color: ray.color,
          intensity: splitIntensity,
          depth: ray.depth + 1,
        });
        queue.push({
          origin: nudgeOrigin(ray.dir),
          dir: ray.dir,
          color: ray.color,
          intensity: transmitIntensity,
          depth: ray.depth + 1,
        });
      } else if (hit.type === 'filter') {
        const transmitIntensity = ray.intensity * (hit.element.transmittance ?? 0.95);
        queue.push({
          origin: nudgeOrigin(ray.dir),
          dir: ray.dir,
          color: hit.element.color ?? ray.color,
          intensity: transmitIntensity,
          depth: ray.depth + 1,
        });
      }
    }

    return { segments, receiverHits, hitElementIds: [...hitElementIds] };
  }

  /**
   * @param {{x: number, y: number}} origin
   * @param {{x: number, y: number}} dir
   * @param {object} scene
   */
  _findClosestHit(origin, dir, scene) {
    let closest = null;

    const consider = (hit, type, element) => {
      if (!hit) return;
      if (!closest || hit.t < closest.t) {
        closest = { ...hit, type, element };
      }
    };

    const segmentGroups = [
      ['mirror', scene.mirrors ?? []],
      ['splitter', scene.splitters ?? []],
      ['filter', scene.filters ?? []],
    ];

    for (const [type, elements] of segmentGroups) {
      for (const el of elements) {
        if (el.enabled === false) continue;
        const { p1, p2 } = segmentEndpoints(el.x, el.y, el.length, el.angle);
        consider(intersectRaySegment(origin, dir, p1, p2), type, el);
      }
    }

    for (const wall of scene.walls ?? []) {
      if (wall.enabled === false) continue;
      consider(intersectRaySegment(origin, dir, wall.p1, wall.p2), 'wall', wall);
    }

    for (const gate of scene.gates ?? []) {
      const seg = getGateSegment(gate);
      if (!seg.enabled) continue;
      consider(intersectRaySegment(origin, dir, seg.p1, seg.p2), 'gate', gate);
    }

    // Moving mainspring hazards with `blocksLight: true` occlude beams as they sweep
    for (const hazard of scene.hazards ?? []) {
      if (!hazard.blocksLight || hazard.active === false) continue;
      if (hazard.type === 'sweeper') {
        const seg = getSweeperSegment(hazard);
        consider(intersectRaySegment(origin, dir, seg.p1, seg.p2), 'wall', hazard);
      } else if (hazard.type === 'piston') {
        const cx = hazard.currentX ?? hazard.p1?.x ?? 0;
        const cy = hazard.currentY ?? hazard.p1?.y ?? 0;
        consider(
          intersectRayCircle(origin, dir, { x: cx, y: cy }, hazard.radius ?? 18),
          'wall',
          hazard
        );
      }
    }

    for (const receiver of scene.receivers ?? []) {
      consider(
        intersectRayCircle(origin, dir, { x: receiver.x, y: receiver.y }, receiver.radius),
        'receiver',
        receiver
      );
    }

    for (const relay of scene.relays ?? []) {
      consider(
        intersectRayCircle(origin, dir, { x: relay.x, y: relay.y }, relay.radius ?? 22),
        'relay',
        relay
      );
    }

    return closest;
  }
}
