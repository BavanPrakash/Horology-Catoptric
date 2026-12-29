import { WORLD } from '@/core/constants.js';

/**
 * DPR-aware canvas sizing and logical-world coordinate mapping (1280×720).
 */
export class CanvasManager {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.dpr = 1;
    this._onResize = () => this.resize();
  }

  attach() {
    this.resize();
    window.addEventListener('resize', this._onResize);
  }

  detach() {
    window.removeEventListener('resize', this._onResize);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width || WORLD.WIDTH);
    const height = Math.max(1, rect.height || WORLD.HEIGHT);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);

    this.scale = Math.min(width / WORLD.WIDTH, height / WORLD.HEIGHT);
    this.offsetX = (width - WORLD.WIDTH * this.scale) * 0.5;
    this.offsetY = (height - WORLD.HEIGHT * this.scale) * 0.5;
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / this.dpr, this.canvas.height / this.dpr);
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);
    return ctx;
  }

  /**
   * Convert viewport client coordinates to logical 1280×720 world coordinates.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ x: number, y: number }}
   */
  clientToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.offsetX) / this.scale,
      y: (localY - this.offsetY) / this.scale,
    };
  }
}
