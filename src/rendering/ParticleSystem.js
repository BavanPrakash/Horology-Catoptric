/**
 * Lightweight pooled particle & harmonic shockwave VFX system for Horology Catoptric.
 * Powers mirror alignment glints, gravity inversion ripples, plate sparks,
 * hazard recoil bursts, and chamber unlock celebrations.
 */

const MAX_PARTICLES = 180;
const MAX_RINGS = 16;

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
  }

  /**
   * Spawn a radial burst of luminous sparks.
   * @param {number} x
   * @param {number} y
   * @param {object} [options]
   */
  emitBurst(
    x,
    y,
    {
      count = 14,
      color = '#ffdf80',
      speedMin = 45,
      speedMax = 175,
      life = 0.65,
      size = 2.6,
    } = {}
  ) {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: size * (0.7 + Math.random() * 0.7),
        life,
        maxLife: life,
      });
    }
  }

  /**
   * Spawn an expanding concentric ring ripple.
   * @param {number} x
   * @param {number} y
   * @param {object} [options]
   */
  emitRing(x, y, { color = '#ffdf80', startRadius = 16, endRadius = 86, life = 0.55 } = {}) {
    if (this.rings.length >= MAX_RINGS) {
      this.rings.shift();
    }
    this.rings.push({ x, y, color, startRadius, endRadius, life, maxLife: life });
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
  }

  /**
   * Advance active particles and ripples.
   * @param {number} dt
   */
  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      }
    }
  }

  /**
   * Render all active particles and shockwave rings with additive glow.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    if (this.particles.length === 0 && this.rings.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const r of this.rings) {
      const t = 1 - r.life / r.maxLife;
      const radius = r.startRadius + (r.endRadius - r.startRadius) * t;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.72);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.4 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
