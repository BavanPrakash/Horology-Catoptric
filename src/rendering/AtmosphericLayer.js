/**
 * Atmospheric background & foreground depth layer for the antique watch-case world:
 * - Volumetric golden sunshafts drifting from the upper-left skylight
 * - Skeletonized background cathedral gears, breathing mainspring spiral & balance wheel
 * - Inner engraved brass watch bezel with ticking chapter marks
 * - Multi-depth floating golden dust motes & luminous bokeh orbs
 * - Subtle warm sepia patina vignette
 */
import { WORLD } from '@/core/constants.js';
import { createBrassGradient, createRubyGradient } from './ProceduralTextures.js';

export class AtmosphericLayer {
  constructor() {
    this.dustMotes = Array.from({ length: 68 }, (_, i) => {
      const layer = i % 3; // 0: far, 1: mid, 2: near bokeh
      return {
        x: ((i * 197 + 43) % WORLD.WIDTH) + 8,
        y: ((i * 131 + 29) % WORLD.HEIGHT) + 8,
        r: layer === 2 ? 2.8 + (i % 3) * 1.15 : layer === 1 ? 1.5 + (i % 2) * 0.6 : 0.9,
        speedY: layer === 2 ? -13 - (i % 4) * 2.5 : layer === 1 ? -7 - (i % 4) * 1.4 : -3.5,
        drift: layer === 2 ? 22 : layer === 1 ? 13 : 6,
        phase: i * 0.83,
        layer,
      };
    });

    this.bgGears = [
      { x: 185, y: 175, radius: 138, teeth: 28, speed: 0.045, alpha: 0.22 },
      { x: 356, y: 102, radius: 66, teeth: 14, speed: -0.09, alpha: 0.18 },
      { x: 1125, y: 585, radius: 158, teeth: 32, speed: -0.036, alpha: 0.2 },
      { x: 960, y: 690, radius: 84, teeth: 18, speed: 0.064, alpha: 0.15 },
      { x: 640, y: 360, radius: 215, teeth: 42, speed: 0.016, alpha: 0.085 },
    ];
  }

  /**
   * Draw distant clockwork machinery, breathing mainspring, and volumetric sunshafts.
   */
  drawBackground(ctx, time, textures) {
    textures.ensureInitialized(ctx);

    if (textures.backdropCanvas) {
      ctx.drawImage(textures.backdropCanvas, 0, 0);
    } else {
      ctx.fillStyle = '#180f08';
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    }

    // Subtle moving golden cathedral haze at center of movement
    const cx = WORLD.WIDTH * 0.5;
    const cy = WORLD.HEIGHT * 0.5;
    const pulse = 0.88 + Math.sin(time * 0.75) * 0.12;
    const hearth = ctx.createRadialGradient(cx, cy - 30, 40, cx, cy, 480);
    hearth.addColorStop(0, `rgba(255, 198, 86, ${0.14 * pulse})`);
    hearth.addColorStop(0.5, `rgba(182, 114, 28, ${0.065 * pulse})`);
    hearth.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hearth;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // Distant skeletonized gears turning quietly in the shadows
    for (const g of this.bgGears) {
      this._drawSilhouetteGear(ctx, g, time);
    }

    // Breathing coiled mainspring barrel tucked at bottom-left
    this._drawMainspring(ctx, 168, 608, 92, time);

    // Oscillating balance wheel with hairspring at upper-right
    this._drawBalanceWheel(ctx, 1110, 148, 76, time);

    // Subtle rotating chapter tick ring around center dial
    this._drawTickRing(ctx, cx, cy, 356, time);

    // Soft golden sunshafts streaming from top-left window/aperture
    this._drawSunshafts(ctx, time);
  }

  /**
   * Draw foreground dust motes, near bokeh sparkles, brass grain, and warm vignette.
   */
  drawForeground(ctx, time, textures, intensity = 1) {
    // Far & mid dust motes + near glowing bokeh orbs
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of this.dustMotes) {
      const x = mote.x + Math.sin(time * (0.42 + mote.layer * 0.14) + mote.phase) * mote.drift;
      const y = ((mote.y + time * mote.speedY) % WORLD.HEIGHT + WORLD.HEIGHT) % WORLD.HEIGHT;
      const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * (1.4 + mote.layer * 0.6) + mote.phase));

      if (mote.layer === 2) {
        const alpha = 0.2 * twinkle * intensity;
        const orb = ctx.createRadialGradient(x, y, 0.2, x, y, mote.r * 3.4);
        orb.addColorStop(0, `rgba(255, 246, 204, ${alpha * 1.4})`);
        orb.addColorStop(0.4, `rgba(255, 198, 74, ${alpha * 0.6})`);
        orb.addColorStop(1, 'rgba(255, 180, 40, 0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(x, y, mote.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const alpha = (mote.layer === 1 ? 0.34 : 0.18) * twinkle * intensity;
        ctx.fillStyle = `rgba(255, 224, 146, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Subtle film/patina grain overlay
    if (textures.grainPattern) {
      ctx.save();
      ctx.fillStyle = textures.grainPattern;
      ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
      ctx.restore();
    }

    // Antique pocket-watch optical vignette
    const vig = ctx.createRadialGradient(
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.HEIGHT * 0.36,
      WORLD.WIDTH * 0.5,
      WORLD.HEIGHT * 0.5,
      WORLD.WIDTH * 0.66
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.75, 'rgba(10, 5, 2, 0.28)');
    vig.addColorStop(1, 'rgba(6, 3, 1, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // Delicate inner gold bezel framing line
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10.5, 10.5, WORLD.WIDTH - 21, WORLD.HEIGHT - 21);
    ctx.restore();
  }

  _drawSilhouetteGear(ctx, g, time) {
    const { x, y, radius, teeth, speed, alpha } = g;
    const outerR = radius + 6;
    const innerR = radius - 8;
    const step = (Math.PI * 2) / teeth;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * speed);
    ctx.globalAlpha = alpha;

    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = i * step;
      const a1 = a0 + step * 0.24;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.74;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.strokeStyle = '#d9a84a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, innerR - 10, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250, 224, 152, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const spokes = Math.max(5, Math.min(8, Math.floor(teeth / 4)));
    for (let i = 0; i < spokes; i += 1) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * radius * 0.18, Math.sin(a) * radius * 0.18);
      ctx.lineTo(Math.cos(a) * (innerR - 10), Math.sin(a) * (innerR - 10));
      ctx.strokeStyle = '#b98632';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = '#3b240b';
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _drawMainspring(ctx, x, y, maxRadius, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.28;

    // Outer recessed barrel ring
    ctx.beginPath();
    ctx.arc(0, 0, maxRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#c9933b';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Animated blued-steel / amber spiral coil
    const breathe = Math.sin(time * 0.9) * 0.04;
    ctx.beginPath();
    const turns = 5.5;
    const steps = 120;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const theta = t * Math.PI * 2 * turns + time * 0.12;
      const r = 14 + t * (maxRadius - 22) * (1 + breathe * (1 - t));
      const px = Math.cos(theta) * r;
      const py = Math.sin(theta) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#e8c474';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Central arbor jewel
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = createRubyGradient(ctx, 0, 0, 10, false);
    ctx.fill();
    ctx.strokeStyle = '#fae19e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  _drawBalanceWheel(ctx, x, y, radius, time) {
    // Classic pocket-watch harmonic oscillation (approx. 2.5 Hz gentle visual tick)
    const swing = Math.sin(time * 3.14) * 1.1;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.34;

    // Outer bridge cock arc
    ctx.beginPath();
    ctx.arc(0, 0, radius + 12, -0.5, 2.2);
    ctx.strokeStyle = '#b98632';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.save();
    ctx.rotate(swing);

    // Weighted brass rim
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#f2ca6b';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Timing screws around the balance wheel perimeter
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (radius + 4), Math.sin(a) * (radius + 4), 2.5, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(
        ctx,
        Math.cos(a) * (radius + 4),
        Math.sin(a) * (radius + 4),
        2.5
      );
      ctx.fill();
    }

    // 3 balance spokes
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.strokeStyle = '#d9a84a';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.restore();

    // Delicate glowing hairspring spiral inside
    ctx.beginPath();
    for (let i = 0; i <= 75; i += 1) {
      const t = i / 75;
      const theta = t * Math.PI * 2 * 3.8 + swing * t * 0.55;
      const r = 8 + t * (radius * 0.56);
      const px = Math.cos(theta) * r;
      const py = Math.sin(theta) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(255, 224, 148, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Luminous ruby shock jewel
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = createRubyGradient(ctx, 0, 0, 8, true);
    ctx.fill();
    ctx.strokeStyle = '#fff0be';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  _drawTickRing(ctx, cx, cy, radius, time) {
    ctx.save();
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2 + time * 0.004;
      const major = i % 5 === 0;
      const inner = major ? radius - 14 : radius - 7;
      ctx.strokeStyle = major
        ? 'rgba(250, 224, 152, 0.3)'
        : 'rgba(232, 190, 102, 0.12)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSunshafts(ctx, time) {
    const shafts = [
      { x0: -60, x1: 260, xb0: 540, xb1: 980, alpha: 0.11, phase: 0 },
      { x0: 140, x1: 380, xb0: 820, xb1: 1180, alpha: 0.075, phase: 1.7 },
      { x0: 360, x1: 520, xb0: 1020, xb1: 1320, alpha: 0.055, phase: 3.1 },
    ];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of shafts) {
      const shimmer = 0.78 + 0.22 * Math.sin(time * 0.65 + s.phase);
      const grad = ctx.createLinearGradient(
        (s.x0 + s.x1) * 0.5,
        0,
        (s.xb0 + s.xb1) * 0.5,
        WORLD.HEIGHT
      );
      grad.addColorStop(0, `rgba(255, 224, 138, ${s.alpha * shimmer})`);
      grad.addColorStop(0.5, `rgba(255, 186, 68, ${s.alpha * 0.48 * shimmer})`);
      grad.addColorStop(1, 'rgba(255, 168, 42, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(s.x0, 0);
      ctx.lineTo(s.x1, 0);
      ctx.lineTo(s.xb1, WORLD.HEIGHT);
      ctx.lineTo(s.xb0, WORLD.HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
