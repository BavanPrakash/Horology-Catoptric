/**
 * Detailed antique pocket-watch mechanical renderer for interactive gear trains
 * and riveted brass structural bulkheads.
 */
import { getGateSegment } from '@/optics/RayTracer.js';
import {
  createBrassGradient,
  createLinearBrass,
  createRubyGradient,
} from './ProceduralTextures.js';

export class MechanicalRenderer {
  /**
   * Draw an ornate brass gear with beveled tooth rim, hollow spokes,
   * golden chaton collar, and ruby/amber jewel pivot.
   */
  drawGear(ctx, gear, isPowered = false, time = 0) {
    const { x, y, radius, teeth, angle } = gear;
    const outerR = radius + 6.5;
    const rootR = radius - 6.5;
    const step = (Math.PI * 2) / teeth;

    ctx.save();
    ctx.translate(x, y);

    // Subtle soft drop shadow beneath wheel for multi-tier depth
    ctx.save();
    ctx.translate(4, 6);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();
    ctx.restore();

    // Warm golden power halo when engaged by solar light
    if (isPowered) {
      const pulse = 0.78 + Math.sin(time * 4.5 + radius * 0.05) * 0.22;
      const halo = ctx.createRadialGradient(0, 0, rootR * 0.4, 0, 0, outerR + 22);
      halo.addColorStop(0, `rgba(255, 206, 92, ${0.28 * pulse})`);
      halo.addColorStop(0.65, `rgba(232, 148, 34, ${0.14 * pulse})`);
      halo.addColorStop(1, 'rgba(232, 148, 34, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, outerR + 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(angle);

    // Involute-inspired trapezoidal brass gear teeth
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = i * step;
      const a1 = a0 + step * 0.2;
      const a2 = a0 + step * 0.48;
      const a3 = a0 + step * 0.68;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
    }
    ctx.closePath();

    ctx.fillStyle = createBrassGradient(ctx, 0, 0, outerR);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = isPowered ? '#fff1bd' : '#58370d';
    ctx.stroke();

    // Inner chamfered rim line
    ctx.beginPath();
    ctx.arc(0, 0, rootR - 4, 0, Math.PI * 2);
    ctx.strokeStyle = isPowered
      ? 'rgba(255, 240, 186, 0.68)'
      : 'rgba(250, 222, 152, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Sculpted skeleton spoke windows revealing the dark mainplate beneath
    const spokes = Math.max(4, Math.min(6, Math.floor(teeth / 3)));
    const spokeOuter = rootR - 9;
    const spokeInner = Math.max(11, radius * 0.29);
    for (let i = 0; i < spokes; i += 1) {
      const start = (i / spokes) * Math.PI * 2 + 0.17;
      const end = ((i + 1) / spokes) * Math.PI * 2 - 0.17;
      ctx.beginPath();
      ctx.arc(0, 0, spokeOuter, start, end);
      ctx.arc(0, 0, spokeInner, end, start, true);
      ctx.closePath();
      ctx.fillStyle = '#140c06';
      ctx.fill();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(250, 224, 152, 0.26)';
      ctx.stroke();
    }

    // Center raised golden chaton collar
    const collarR = Math.max(9, radius * 0.19);
    ctx.beginPath();
    ctx.arc(0, 0, collarR, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, collarR);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#3b2207';
    ctx.stroke();

    // Pivot jewel (ruby when idle, incandescent amber-gold when sun-powered)
    const jewelR = Math.max(5.5, radius * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, jewelR, 0, Math.PI * 2);
    ctx.fillStyle = createRubyGradient(ctx, 0, 0, jewelR, isPowered);
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#fae19e';
    ctx.stroke();

    // Specular jewel highlight dot
    ctx.beginPath();
    ctx.arc(-jewelR * 0.3, -jewelR * 0.3, jewelR * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw an antique riveted brass bulkhead wall / escapement strut.
   */
  drawWall(ctx, wall) {
    const { p1, p2 } = wall;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(p1.x, p1.y);
    ctx.rotate(angle);

    // Contact drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.roundRect(-8, -8, len + 16, 24, 10);
    ctx.fill();

    // Outer beveled brass frame
    ctx.fillStyle = createLinearBrass(ctx, 0, -11, 0, 11);
    ctx.beginPath();
    ctx.roundRect(-10, -11, len + 20, 22, 10);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#331d07';
    ctx.stroke();

    // Dark mahogany / blued-iron recessed channel
    ctx.fillStyle = '#24160b';
    ctx.beginPath();
    ctx.roundRect(6, -5.5, Math.max(0, len - 12), 11, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 224, 152, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Center decorative rivets along the bulkhead
    const rivetCount = Math.max(1, Math.floor(len / 56));
    for (let i = 0; i <= rivetCount; i += 1) {
      const rx = (i / rivetCount) * len;
      const rr = i === 0 || i === rivetCount ? 9 : 4.5;
      ctx.beginPath();
      ctx.arc(rx, 0, rr, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(ctx, rx, 0, rr);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#2e1a06';
      ctx.stroke();

      if (rr > 6) {
        ctx.strokeStyle = 'rgba(38, 22, 6, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(rx - 4.5, -2.5);
        ctx.lineTo(rx + 4.5, 2.5);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Draw a sliding mechanical brass shutter gate linked to a solar latch receiver.
   */
  drawGate(ctx, gate, time) {
    const fullDx = gate.p2.x - gate.p1.x;
    const fullDy = gate.p2.y - gate.p1.y;
    const fullLen = Math.hypot(fullDx, fullDy);
    const angle = Math.atan2(fullDy, fullDx);
    const seg = getGateSegment(gate);
    const closedLen = fullLen * seg.closedRatio;

    ctx.save();
    ctx.translate(gate.p1.x, gate.p1.y);
    ctx.rotate(angle);

    // Recessed mechanical slide rail showing full shutter travel
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.25)';
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(fullLen, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active sliding brass portcullis leaf
    if (closedLen > 4) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.roundRect(0, -7, closedLen, 18, 5);
      ctx.fill();

      ctx.fillStyle = createLinearBrass(ctx, 0, -9, 0, 9);
      ctx.beginPath();
      ctx.roundRect(0, -9, closedLen, 18, 5);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#331d07';
      ctx.stroke();

      // Glowing lock seam showing optical interlock state
      const pulse = 0.65 + Math.sin(time * 5) * 0.35;
      ctx.strokeStyle = gate.openAmount > 0.1
        ? `rgba(255, 232, 138, ${0.85 * pulse})`
        : 'rgba(180, 62, 42, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(Math.max(6, closedLen - 6), 0);
      ctx.stroke();
    }

    // End mounting housing socket at p1
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, 10);
    ctx.fill();
    ctx.strokeStyle = '#fae19e';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Small amber latch indicator dot
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = gate.isOpen ? '#ffdf80' : '#a83428';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw an antique brass floor pressure plate that depresses and glows when activated.
   */
  drawPressurePlate(ctx, plate, time) {
    const halfW = (plate.width ?? 74) * 0.5;
    const depress = (plate.depressAmount ?? 0) * 6;
    const active = Boolean(plate.pressed);

    ctx.save();
    ctx.translate(plate.x, plate.y);

    // Recessed socket frame
    ctx.fillStyle = '#1b1109';
    ctx.strokeStyle = '#6b4714';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-halfW - 4, -4, (halfW + 4) * 2, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Soft golden activation glow rising from plate
    if (active) {
      const pulse = 0.78 + Math.sin(time * 6) * 0.22;
      const glow = ctx.createRadialGradient(0, 0, 6, 0, -4, halfW + 18);
      glow.addColorStop(0, `rgba(255, 224, 128, ${0.42 * pulse})`);
      glow.addColorStop(1, 'rgba(255, 198, 72, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -4, halfW + 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moving brass tread cap
    ctx.fillStyle = createLinearBrass(ctx, -halfW, -8 + depress, halfW, 2 + depress);
    ctx.beginPath();
    ctx.roundRect(-halfW, -8 + depress, halfW * 2, 10, 3);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = active ? '#fff4cc' : '#3a2208';
    ctx.stroke();

    // Glowing rune seam
    ctx.strokeStyle = active ? '#fff0ad' : 'rgba(180, 62, 42, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-halfW + 10, -3 + depress);
    ctx.lineTo(halfW - 10, -3 + depress);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw a heavy pushable brass counterweight orb affected by gravity.
   */
  drawWeight(ctx, weight) {
    const r = weight.radius ?? 20;
    ctx.save();
    ctx.translate(weight.x, weight.y);

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.85, r * 0.9, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Solid sculpted brass weight body
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, r);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fae19e';
    ctx.stroke();

    // Engraved crossed iron band
    ctx.strokeStyle = '#3a2207';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r + 4, 0);
    ctx.lineTo(r - 4, 0);
    ctx.moveTo(0, -r + 4);
    ctx.lineTo(0, r - 4);
    ctx.stroke();

    // Central brass ring knob
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#c9933b';
    ctx.fill();
    ctx.strokeStyle = '#fff0be';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw a glowing antique pendulum polarity inversion pad.
   */
  drawGravityPad(ctx, pad, time) {
    const r = pad.radius ?? 26;
    const pulse = 0.72 + Math.sin(time * 3.8) * 0.28 + (pad.pulse ?? 0) * 0.6;

    ctx.save();
    ctx.translate(pad.x, pad.y);

    // Radiant sapphire-gold polarity aura
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, r + 16);
    glow.addColorStop(0, `rgba(105, 200, 255, ${0.28 * pulse})`);
    glow.addColorStop(0.6, `rgba(232, 190, 102, ${0.1 * pulse})`);
    glow.addColorStop(1, 'rgba(105, 200, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 16, 0, Math.PI * 2);
    ctx.fill();

    // Outer brass ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 28, 38, 0.72)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#9be0ff';
    ctx.stroke();

    // Up/Down polarity chevrons
    ctx.strokeStyle = '#e6f7ff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -3);
    ctx.lineTo(0, -11);
    ctx.lineTo(7, -3);
    ctx.moveTo(-7, 3);
    ctx.lineTo(0, 11);
    ctx.lineTo(7, 3);
    ctx.stroke();

    ctx.restore();
  }
}
