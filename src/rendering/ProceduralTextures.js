import { WORLD } from '@/core/constants.js';

/**
 * Helper drawing routines for antique watch-case guilloché dials and brass gradients.
 */

export function createBrassGradient(ctx, x, y, radius) {
  const grad = ctx.createRadialGradient(
    x - radius * 0.3,
    y - radius * 0.3,
    radius * 0.08,
    x,
    y,
    radius
  );
  grad.addColorStop(0, '#fae19e');
  grad.addColorStop(0.45, '#c9933b');
  grad.addColorStop(0.85, '#7c5216');
  grad.addColorStop(1, '#3d2508');
  return grad;
}

export function drawWatchDialBackdrop(ctx, time) {
  // Deep mahogany pocket-watch interior
  const bg = ctx.createRadialGradient(
    WORLD.WIDTH * 0.5,
    WORLD.HEIGHT * 0.44,
    80,
    WORLD.WIDTH * 0.5,
    WORLD.HEIGHT * 0.5,
    WORLD.WIDTH * 0.65
  );
  bg.addColorStop(0, '#362313');
  bg.addColorStop(0.45, '#1f130a');
  bg.addColorStop(1, '#0c0704');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

  // Subtle ambient sunshaft wash from upper-left
  ctx.save();
  const shaft = ctx.createLinearGradient(0, 0, WORLD.WIDTH * 0.72, WORLD.HEIGHT * 0.8);
  shaft.addColorStop(0, 'rgba(255, 214, 118, 0.14)');
  shaft.addColorStop(0.45, 'rgba(255, 194, 78, 0.05)');
  shaft.addColorStop(1, 'rgba(255, 194, 78, 0)');
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(420, 0);
  ctx.lineTo(1060, WORLD.HEIGHT);
  ctx.lineTo(120, WORLD.HEIGHT);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Concentric engraved chronometer dial rings
  const cx = WORLD.WIDTH * 0.5;
  const cy = WORLD.HEIGHT * 0.5;
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 190, 102, 0.11)';
  for (const r of [165, 250, 320, 410]) {
    ctx.lineWidth = r === 320 ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree ticks around the 320px dial ring
  for (let i = 0; i < 60; i += 1) {
    const a = (i / 60) * Math.PI * 2 + time * 0.004;
    const isMajor = i % 5 === 0;
    const inner = isMajor ? 304 : 313;
    const outer = 320;
    ctx.strokeStyle = isMajor
      ? 'rgba(250, 225, 158, 0.25)'
      : 'rgba(232, 190, 102, 0.11)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGear(ctx, gear, isLit = false) {
  const { x, y, radius, teeth, angle } = gear;
  const outerR = radius + 6;
  const innerR = radius - 7;
  const step = (Math.PI * 2) / teeth;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (isLit) {
    ctx.shadowColor = 'rgba(255, 203, 87, 0.55)';
    ctx.shadowBlur = 18;
  }

  // Gear tooth silhouette
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.48;
    const a3 = a0 + step * 0.72;
    if (i === 0) {
      ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    } else {
      ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    }
    ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
  }
  ctx.closePath();

  ctx.fillStyle = createBrassGradient(ctx, 0, 0, outerR);
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = isLit ? '#fae19e' : '#6b4714';
  ctx.stroke();

  // Hollow spoke cutouts for authentic pocket-watch wheel look
  ctx.shadowBlur = 0;
  const spokes = Math.max(4, Math.min(6, Math.floor(teeth / 3)));
  const spokeOuter = innerR - 8;
  const spokeInner = radius * 0.28;
  ctx.fillStyle = '#1b1109';
  for (let i = 0; i < spokes; i += 1) {
    const start = (i / spokes) * Math.PI * 2 + 0.16;
    const end = ((i + 1) / spokes) * Math.PI * 2 - 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, spokeOuter, start, end);
    ctx.arc(0, 0, spokeInner, end, start, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 225, 158, 0.2)';
    ctx.stroke();
  }

  // Center jewel bearing
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(5, radius * 0.12), 0, Math.PI * 2);
  ctx.fillStyle = isLit ? '#fff2bd' : '#9c2d2d';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#fae19e';
  ctx.stroke();

  ctx.restore();
}
