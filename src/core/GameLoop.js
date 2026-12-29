import { TIMING } from './constants.js';

/**
 * Fixed-timestep simulation loop with frame-delta clamping.
 * Accepts injectable scheduler functions so tests can drive frames deterministically.
 */
export class GameLoop {
  /**
   * @param {object} options
   * @param {(fixedDt: number) => void} options.onUpdate
   * @param {(alpha: number) => void} options.onRender
   * @param {number} [options.fixedDt]
   * @param {number} [options.maxFrameDt]
   * @param {(cb: FrameRequestCallback) => number} [options.schedule]
   * @param {(id: number) => void} [options.cancel]
   */
  constructor({
    onUpdate,
    onRender,
    fixedDt = TIMING.FIXED_DT,
    maxFrameDt = TIMING.MAX_FRAME_DT,
    schedule = (cb) => requestAnimationFrame(cb),
    cancel = (id) => cancelAnimationFrame(id),
  }) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    this.fixedDt = fixedDt;
    this.maxFrameDt = maxFrameDt;
    this.schedule = schedule;
    this.cancel = cancel;

    this.running = false;
    this.rafId = null;
    this.lastTime = null;
    this.accumulator = 0;

    this._boundTick = (timestamp) => this.tick(timestamp);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = null;
    this.accumulator = 0;
    this.rafId = this.schedule(this._boundTick);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      this.cancel(this.rafId);
      this.rafId = null;
    }
    this.lastTime = null;
    this.accumulator = 0;
  }

  /**
   * Process a single frame at the given timestamp in milliseconds.
   * @param {number} timestamp
   */
  tick(timestamp) {
    if (!this.running) return;

    if (this.lastTime === null) {
      this.lastTime = timestamp;
    }

    const rawDt = Math.max(0, (timestamp - this.lastTime) / 1000);
    const frameDt = Math.min(rawDt, this.maxFrameDt);
    this.lastTime = timestamp;
    this.accumulator += frameDt;

    while (this.accumulator >= this.fixedDt) {
      this.onUpdate(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }

    const alpha = this.accumulator / this.fixedDt;
    this.onRender(alpha);

    if (this.running) {
      this.rafId = this.schedule(this._boundTick);
    }
  }
}
