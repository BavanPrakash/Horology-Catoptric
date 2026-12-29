/**
 * Celebratory Golden Ending Sequence rendered over the live pocket-watch canvas
 * when the player completes the final chamber (`GAME_STATES.VICTORY`).
 */
import { WORLD } from '@/core/constants.js';

export class EndingSequence {
  constructor() {
    this.embers = Array.from({ length: 54 }, (_, i) => ({
      angle: (i / 54) * Math.PI * 2,
      speed: 28 + (i % 7) * 14,
      size: 1.8 + (i % 3) * 1.1,
      phase: i * 0.61,
      hue: i % 5 === 0 ? 'sapphire' : 'gold',
    }));
  }

  /**
   * Draw expanding harmonic golden chime rings, radiant sunbeam nova, and ascending embers.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} time
   */
  render(ctx, time) {
    const cx = WORLD.WIDTH * 0.5;
    const cy = WORLD.HEIGHT * 0.5;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Warm radiant cathedral core wash
    const breathe = 0.85 + Math.sin(time * 2.2) * 0.15;
    const nova = ctx.createRadialGradient(cx, cy, 24, cx, cy, 520);
    nova.addColorStop(0, `rgba(255, 242, 186, ${0.34 * breathe})`);
    nova.addColorStop(0.45, `rgba(255, 198, 72, ${0.18 * breathe})`);
    nova.addColorStop(1, 'rgba(255, 168, 42, 0)');
    ctx.fillStyle = nova;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // 2. Rotating golden sunburst rays behind the Victory crest
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.08);
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const spread = 0.045;
      const grad = ctx.createRadialGradient(0, 0, 30, 0, 0, 560);
      grad.addColorStop(0, 'rgba(255, 232, 152, 0.22)');
      grad.addColorStop(1, 'rgba(255, 200, 74, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - spread) * 560, Math.sin(a - spread) * 560);
      ctx.lineTo(Math.cos(a + spread) * 560, Math.sin(a + spread) * 560);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. Concentric expanding harmonic chime rings
    for (let i = 0; i < 3; i += 1) {
      const cycle = ((time * 0.45 + i * 0.33) % 1);
      const r = 60 + cycle * 440;
      const alpha = (1 - cycle) * 0.34;
      ctx.strokeStyle = i % 2 === 0
        ? `rgba(255, 224, 132, ${alpha})`
        : `rgba(130, 215, 255, ${alpha * 0.7})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Radial golden & sapphire starlight embers
    for (const ember of this.embers) {
      const dist = ((time * ember.speed + ember.phase * 60) % 480) + 40;
      const drift = Math.sin(time * 1.4 + ember.phase) * 0.08;
      const x = cx + Math.cos(ember.angle + drift) * dist;
      const y = cy + Math.sin(ember.angle + drift) * dist;
      const fade = Math.max(0, 1 - dist / 520);
      ctx.fillStyle =
        ember.hue === 'sapphire'
          ? `rgba(155, 226, 255, ${0.72 * fade})`
          : `rgba(255, 236, 168, ${0.85 * fade})`;
      ctx.beginPath();
      ctx.arc(x, y, ember.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
