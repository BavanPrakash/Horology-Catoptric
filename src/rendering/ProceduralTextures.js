/**
 * Offscreen-cached procedural textures and antique horological material gradients.
 * Caching heavy static textures (guilloché dial, brushed brass, subtle patina grain)
 * keeps frame rendering crisp and fast at 60 FPS across HiDPI displays.
 */
import { WORLD } from '@/core/constants.js';

/**
 * Radial antique brass gradient centered slightly toward the upper-left key light.
 */
export function createBrassGradient(ctx, x, y, radius) {
  const grad = ctx.createRadialGradient(
    x - radius * 0.34,
    y - radius * 0.34,
    radius * 0.06,
    x,
    y,
    radius
  );
  grad.addColorStop(0, '#fff0be');
  grad.addColorStop(0.28, '#e8bc62');
  grad.addColorStop(0.62, '#a97527');
  grad.addColorStop(0.88, '#5f3b0e');
  grad.addColorStop(1, '#2b1805');
  return grad;
}

/**
 * Linear burnished gold gradient for bezels, bars, and engraved rims.
 */
export function createLinearBrass(ctx, x1, y1, x2, y2) {
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, '#5a380d');
  grad.addColorStop(0.22, '#e2b254');
  grad.addColorStop(0.5, '#fff0bd');
  grad.addColorStop(0.76, '#b8822e');
  grad.addColorStop(1, '#4a2d0a');
  return grad;
}

/**
 * Deep ruby jewel bearing gradient used inside pocket-watch pivot chatons.
 */
export function createRubyGradient(ctx, x, y, radius, glowing = false) {
  const grad = ctx.createRadialGradient(
    x - radius * 0.3,
    y - radius * 0.3,
    radius * 0.05,
    x,
    y,
    radius
  );
  if (glowing) {
    grad.addColorStop(0, '#fff8db');
    grad.addColorStop(0.35, '#ffbe5c');
    grad.addColorStop(0.72, '#c84b1c');
    grad.addColorStop(1, '#4c1406');
  } else {
    grad.addColorStop(0, '#ffd0d0');
    grad.addColorStop(0.28, '#d9384a');
    grad.addColorStop(0.7, '#7c1222');
    grad.addColorStop(1, '#2e050b');
  }
  return grad;
}

/**
 * Helper to create an offscreen canvas safely (returns null in headless Node).
 */
function createOffscreen(width, height) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

/**
 * Holds cached static canvas layers for the antique pocket-watch interior.
 */
export class ProceduralTextures {
  constructor() {
    this.backdropCanvas = null;
    this.grainPattern = null;
    this._initialized = false;
  }

  ensureInitialized(ctx) {
    if (this._initialized) return;
    this._initialized = true;
    this.backdropCanvas = this._buildBackdropCache();
    this.grainPattern = this._buildGrainPattern(ctx);
  }

  _buildGrainPattern(ctx) {
    const size = 160;
    const c = createOffscreen(size, size);
    if (!c) return null;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    const data = img.data;
    // Deterministic pseudo-random warm sepia grain (no runtime flicker)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < data.length; i += 4) {
      const n = rand() * 255;
      data[i] = n;
      data[i + 1] = n * 0.88;
      data[i + 2] = n * 0.65;
      data[i + 3] = 10 + rand() * 14;
    }
    g.putImageData(img, 0, 0);
    return ctx.createPattern(c, 'repeat');
  }

  _buildBackdropCache() {
    const c = createOffscreen(WORLD.WIDTH, WORLD.HEIGHT);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const cx = WORLD.WIDTH * 0.5;
    const cy = WORLD.HEIGHT * 0.5;

    // 1. Deep mahogany & burnished amber pocket-watch recess
    const base = ctx.createRadialGradient(cx - 120, cy - 80, 60, cx, cy, WORLD.WIDTH * 0.68);
    base.addColorStop(0, '#442c16');
    base.addColorStop(0.28, '#2b1a0c');
    base.addColorStop(0.62, '#170e07');
    base.addColorStop(1, '#080402');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    // 2. Lathe-turned radial sunburst guilloché engraving on inner mainplate
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 144; i += 1) {
      const a = (i / 144) * Math.PI * 2;
      const major = i % 12 === 0;
      ctx.strokeStyle = major
        ? 'rgba(250, 224, 152, 0.09)'
        : 'rgba(220, 176, 92, 0.032)';
      ctx.lineWidth = major ? 1.5 : 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 115, Math.sin(a) * 115);
      ctx.lineTo(Math.cos(a) * 445, Math.sin(a) * 445);
      ctx.stroke();
    }

    // Concentric Perlage (engine-turned overlapping circular polish) ring
    for (let ring = 0; ring < 3; ring += 1) {
      const ringR = 235 + ring * 78;
      const count = 28 + ring * 10;
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + ring * 0.2;
        const px = Math.cos(a) * ringR;
        const py = Math.sin(a) * ringR;
        ctx.strokeStyle = 'rgba(250, 222, 152, 0.038)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 24, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Delicate engraved compass arcs
    const ringRadii = [148, 228, 304, 336, 405, 515];
    for (const r of ringRadii) {
      ctx.strokeStyle =
        r === 304 || r === 336
          ? 'rgba(242, 200, 108, 0.22)'
          : 'rgba(232, 190, 102, 0.095)';
      ctx.lineWidth = r === 336 ? 2 : 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Roman numerals inlaid between rings 304 and 336
    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = 'rgba(248, 218, 146, 0.34)';
    ctx.font = '600 18px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const nx = Math.cos(a) * 320;
      const ny = Math.sin(a) * 320;
      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(numerals[i], 0, 0);
      ctx.restore();
    }

    ctx.restore();

    // 4. Sculpted antique brass corner filigree & riveted bridge plates
    this._drawCornerBridges(ctx);

    return c;
  }

  _drawCornerBridges(ctx) {
    const corners = [
      { sx: 1, sy: 1, ox: 0, oy: 0 },
      { sx: -1, sy: 1, ox: WORLD.WIDTH, oy: 0 },
      { sx: 1, sy: -1, ox: 0, oy: WORLD.HEIGHT },
      { sx: -1, sy: -1, ox: WORLD.WIDTH, oy: WORLD.HEIGHT },
    ];

    for (const { sx, sy, ox, oy } of corners) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(sx, sy);

      // Swept brass mounting plate
      const plateGrad = ctx.createLinearGradient(0, 0, 170, 170);
      plateGrad.addColorStop(0, 'rgba(116, 76, 24, 0.72)');
      plateGrad.addColorStop(0.55, 'rgba(66, 40, 12, 0.56)');
      plateGrad.addColorStop(1, 'rgba(30, 18, 6, 0)');
      ctx.fillStyle = plateGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(205, 0);
      ctx.quadraticCurveTo(100, 38, 38, 100);
      ctx.quadraticCurveTo(18, 155, 0, 210);
      ctx.closePath();
      ctx.fill();

      // Engraved inner gold trim curve
      ctx.strokeStyle = 'rgba(250, 224, 152, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(14, 160);
      ctx.quadraticCurveTo(38, 48, 160, 14);
      ctx.stroke();

      // Fine decorative filigree arc
      ctx.strokeStyle = 'rgba(232, 190, 102, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0.14, Math.PI * 0.5 - 0.14);
      ctx.stroke();

      // Corner brass rivets
      const rivets = [
        [24, 24, 7.5],
        [92, 18, 4.5],
        [18, 92, 4.5],
      ];
      for (const [rx, ry, rr] of rivets) {
        ctx.beginPath();
        ctx.arc(rx, ry, rr, 0, Math.PI * 2);
        ctx.fillStyle = createBrassGradient(ctx, rx, ry, rr);
        ctx.fill();
        ctx.strokeStyle = 'rgba(38, 22, 6, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Slotted screw head line
        ctx.strokeStyle = 'rgba(38, 22, 6, 0.72)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx - rr * 0.55, ry - rr * 0.25);
        ctx.lineTo(rx + rr * 0.55, ry + rr * 0.25);
        ctx.stroke();
      }

      ctx.restore();
    }
  }
}
