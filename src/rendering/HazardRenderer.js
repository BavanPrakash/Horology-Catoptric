/**
 * Antique horological renderer for moving mainspring hazards:
 * - Sweeping tension blades with coiling inner spiral springs & dashed warning arcs
 * - Sliding escapement pistons with compressing zig-zag brass coils & ruby glow lamps
 */
import { getSweeperSegment } from '@/mechanics/HazardSystem.js';
import { createBrassGradient } from './ProceduralTextures.js';

export class HazardRenderer {
  /**
   * Draw all moving mainspring hazards in a chamber.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array<object>} hazards
   * @param {number} time
   */
  drawHazards(ctx, hazards, time) {
    if (!hazards || hazards.length === 0) return;

    for (const h of hazards) {
      if (h.active === false) continue;
      if (h.type === 'sweeper') {
        this._drawSweeper(ctx, h, time);
      } else if (h.type === 'piston') {
        this._drawPiston(ctx, h, time);
      }
    }
  }

  /**
   * Draw a compact coiled brass slipping-mainspring tension gauge in the bottom-right corner.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object | null} spring
   * @param {number} time
   */
  drawMainspringGauge(ctx, spring, time) {
    if (!spring) return;
    const x = 1196;
    const y = 602;
    const r = 34;
    const t = Math.max(0, Math.min(1, spring.tension ?? 0));
    const danger = spring.slipping || t > 0.78;
    const calm = Boolean(spring.stabilized);

    ctx.save();
    ctx.translate(x, y);

    // Outer recessed brass bezel
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 11, 5, 0.82)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = danger ? '#ff7c4d' : calm ? '#9be0ff' : '#c9933b';
    ctx.stroke();

    // Animated spiral mainspring coil tightening with tension
    ctx.beginPath();
    const turns = 2.4 + t * 2.2;
    for (let i = 0; i <= 56; i += 1) {
      const u = i / 56;
      const theta = u * Math.PI * 2 * turns + time * (spring.slipping ? -7 : 0.6);
      const rad = 5 + u * (r - 11) * (1 - t * 0.2);
      const sx = Math.cos(theta) * rad;
      const sy = Math.sin(theta) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = danger ? '#ff9666' : calm ? '#8bdcff' : '#f2ca6b';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Outer tension arc progress meter
    ctx.beginPath();
    ctx.arc(0, 0, r + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t);
    ctx.strokeStyle = danger ? '#ff6438' : calm ? '#69c8ff' : '#ffcb57';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Compact label beneath bezel
    ctx.fillStyle = danger ? '#ffc2a8' : calm ? '#c8eeff' : 'rgba(250, 224, 152, 0.78)';
    ctx.font = '600 8.5px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(spring.slipping ? 'SLIP!' : calm ? 'CALMED' : 'TENSION', 0, r + 10);

    ctx.restore();
  }

  /**
   * Draw an ornate ticking Gravity Clock dial showing sweeping countdown hand,
   * current polarity direction, warning pulse, and locked sapphire glow.
   */
  drawGravityClock(ctx, clock, gravity, time, offsetX = 0) {
    if (!clock) return;
    const x = 1196 + offsetX;
    const y = 602;
    const r = 36;
    const progress = Math.max(0, Math.min(1, clock.progress ?? 0));
    const locked = Boolean(clock.locked);
    const warn = Boolean(clock.warning);
    const pulse = 0.7 + Math.sin(time * (warn ? 14 : 3)) * 0.3;

    ctx.save();
    ctx.translate(x, y);

    // Subtle warning aura during final second before gravity shift
    if (warn || locked) {
      const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r + 20);
      aura.addColorStop(
        0,
        locked ? 'rgba(105, 200, 255, 0.28)' : `rgba(255, 168, 56, ${0.32 * pulse})`
      );
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r + 20, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer recessed clock bezel
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16, 10, 5, 0.84)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = locked ? '#9be0ff' : warn ? '#ffaa44' : '#c9933b';
    ctx.stroke();

    // Countdown progress ring
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = locked ? '#69c8ff' : warn ? '#ff8844' : '#ffcb57';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Sweeping gilded clock hand
    const handAngle = -Math.PI / 2 + progress * Math.PI * 2;
    ctx.strokeStyle = locked ? '#c8eeff' : '#fff3c4';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(handAngle) * (r - 10), Math.sin(handAngle) * (r - 10));
    ctx.stroke();

    // Current gravity vector arrow pip
    const gAngle = Math.atan2(gravity?.y ?? 1, gravity?.x ?? 0);
    ctx.fillStyle = locked ? '#9be0ff' : '#ffcb57';
    ctx.beginPath();
    ctx.arc(Math.cos(gAngle) * (r - 16), Math.sin(gAngle) * (r - 16), 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Center hub jewel
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fae19e';
    ctx.fill();

    // Compact label
    ctx.fillStyle = locked ? '#c8eeff' : warn ? '#ffd2a0' : 'rgba(250, 224, 152, 0.8)';
    ctx.font = '600 8.5px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(locked ? 'LOCKED' : warn ? 'SHIFT!' : 'GRAV CLK', 0, r + 10);

    ctx.restore();
  }

  _drawSweeper(ctx, h, time) {
    const { x, y, length = 110, startAngle = -Math.PI * 0.75, endAngle = -Math.PI * 0.25 } = h;
    const seg = getSweeperSegment(h);
    const speedGlow = 0.35 + (h.speedFactor ?? 0.5) * 0.65;

    ctx.save();

    // 1. Fair dashed sweep warning arc showing exact danger path
    if (!h.continuous) {
      const a0 = Math.min(startAngle, endAngle);
      const a1 = Math.max(startAngle, endAngle);
      ctx.save();
      ctx.strokeStyle = `rgba(232, 108, 62, ${0.18 + 0.14 * speedGlow})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 8]);
      ctx.beginPath();
      ctx.arc(x, y, length, a0, a1);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft translucent sweep cone tint
      ctx.fillStyle = `rgba(210, 74, 38, ${0.045 + 0.03 * speedGlow})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, length, a0, a1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Contact shadow beneath sweeping blade
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = (h.bladeWidth ?? 12) + 4;
    ctx.beginPath();
    ctx.moveTo(seg.p1.x + 3, seg.p1.y + 5);
    ctx.lineTo(seg.p2.x + 3, seg.p2.y + 5);
    ctx.stroke();
    ctx.restore();

    // 3. Blued-steel mainspring arm with incandescent danger edge
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(seg.angle);

    // Tapered metallic blade silhouette (cools to burnished golden brass when braked!)
    const halfW = (h.bladeWidth ?? 12) * 0.5;
    ctx.fillStyle = h.braked ? '#5a4318' : '#2c2530';
    ctx.strokeStyle = h.braked
      ? 'rgba(250, 224, 152, 0.85)'
      : `rgba(255, 130, 68, ${0.55 + 0.45 * speedGlow})`;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = h.braked ? 'rgba(255, 206, 92, 0.65)' : 'rgba(255, 96, 42, 0.65)';
    ctx.shadowBlur = h.braked ? 12 : 10 * speedGlow;
    ctx.beginPath();
    ctx.moveTo(14, -halfW * 1.15);
    ctx.lineTo(length, -halfW * 0.6);
    ctx.arc(length, 0, halfW * 0.65, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(14, halfW * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing copper-amber tension vein running down the blade
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255, 208, 122, ${0.5 + 0.5 * speedGlow})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(length - 8, 0);
    ctx.stroke();

    // Weighted tip jewel cap
    ctx.beginPath();
    ctx.arc(length - 2, 0, halfW * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, length - 2, 0, halfW * 0.85);
    ctx.fill();
    ctx.strokeStyle = '#ff884d';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();

    // 4. Coiled tension mainspring anchor pivot
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1109';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#c9933b';
    ctx.stroke();

    // Dynamic inner spiral spring tightening/uncoiling with arm angle
    ctx.beginPath();
    const twist = (h.phase ?? 0.5) * 0.55;
    for (let i = 0; i <= 52; i += 1) {
      const u = i / 52;
      const theta = u * Math.PI * 2 * 3.1 + seg.angle * 0.5 + twist;
      const r = 5 + u * 15;
      const sx = Math.cos(theta) * r;
      const sy = Math.sin(theta) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = `rgba(255, 198, 92, ${0.65 + 0.25 * Math.sin(time * 6)})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Central brass hub cap
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#fae19e';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawPiston(ctx, h, time) {
    const p1 = h.p1 ?? { x: 0, y: 0 };
    const p2 = h.p2 ?? { x: 0, y: 0 };
    const cx = h.currentX ?? p1.x;
    const cy = h.currentY ?? p1.y;
    const radius = h.radius ?? 18;
    const speedGlow = 0.35 + (h.speedFactor ?? 0.5) * 0.65;

    ctx.save();

    // 1. Fair recessed track rail showing complete piston stroke path
    ctx.strokeStyle = 'rgba(232, 108, 62, 0.28)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Dynamic compressing/stretching zig-zag brass mainspring coil
    const dx = cx - p1.x;
    const dy = cy - p1.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    if (len > 10) {
      ctx.save();
      ctx.translate(p1.x, p1.y);
      ctx.rotate(angle);
      const coils = 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 1; i < coils; i += 1) {
        const sx = (i / coils) * len;
        const sy = i % 2 === 0 ? -9 : 9;
        ctx.lineTo(sx, sy);
      }
      ctx.lineTo(len, 0);
      ctx.strokeStyle = '#d9a44a';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // 3. Anchor socket at p1
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, p1.x, p1.y, 12);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#3a2208';
    ctx.stroke();

    // 4. Moving piston head with glowing ruby hazard lamp
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 4, radius + 1, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, cx, cy, radius);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(255, 134, 72, ${0.65 + 0.35 * speedGlow})`;
    ctx.shadowColor = 'rgba(255, 92, 42, 0.65)';
    ctx.shadowBlur = 12 * speedGlow;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner incandescent ruby warning core
    const pulse = 0.78 + Math.sin(time * 7) * 0.22;
    const lamp = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, radius * 0.56);
    lamp.addColorStop(0, '#fff0da');
    lamp.addColorStop(0.45, `rgba(255, 98, 52, ${pulse})`);
    lamp.addColorStop(1, '#581108');
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = lamp;
    ctx.fill();

    ctx.restore();
  }
}
