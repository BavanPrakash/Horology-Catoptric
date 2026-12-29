import { OPTICS } from '@/core/constants.js';
import {
  intersectRayCircle,
  intersectRaySegment,
  segmentEndpoints,
} from '@/math/geometry.js';
import { add, fromAngle, normalize, reflect, scale } from '@/math/vec2.js';
import { createBeamSegment } from './LightBeam.js';

/**
 * Pure catoptric 2D ray tracer supporting:
 * - flat double-sided brass mirrors (specular reflection)
 * - beam splitters (half-reflection + half-transmission)
 * - walls / absorbers (blocking struts)
 * - optical filters (recolor transmitted beam)
 * - circular solar receivers (collect incident light energy)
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
   * Trace all emitters against the level's optical elements.
   * @param {object} scene
   * @param {Array<object>} scene.emitters
   * @param {Array<object>} [scene.mirrors]
   * @param {Array<object>} [scene.splitters]
   * @param {Array<object>} [scene.filters]
   * @param {Array<object>} [scene.walls]
   * @param {Array<object>} [scene.receivers]
   * @returns {{ segments: Array<object>, receiverHits: Record<string, number> }}
   */
  trace(scene) {
    const segments = [];
    /** @type {Record<string, number>} */
    const receiverHits = {};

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
            color: ray.color,
            intensity: ray.intensity,
            depth: ray.depth,
          })
        );
        continue;
      }

      segments.push(
        createBeamSegment({
          start: ray.origin,
          end: hit.point,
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

      if (hit.type === 'wall') {
        continue;
      }

      const nudgeOrigin = (dir) => add(hit.point, scale(dir, OPTICS.EPSILON * 10));

      if (hit.type === 'mirror') {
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
        const splitIntensity = ray.intensity * 0.5;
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
          intensity: splitIntensity,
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

    return { segments, receiverHits };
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
      consider(
        intersectRaySegment(origin, dir, wall.p1, wall.p2),
        'wall',
        wall
      );
    }

    for (const receiver of scene.receivers ?? []) {
      consider(
        intersectRayCircle(origin, dir, { x: receiver.x, y: receiver.y }, receiver.radius),
        'receiver',
        receiver
      );
    }

    return closest;
  }
}
