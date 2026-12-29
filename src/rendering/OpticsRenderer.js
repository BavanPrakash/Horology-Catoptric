/**
 * Golden optical & catoptric renderer for sun-lantern emitters, gimballed brass mirrors,
 * crystal beam splitters, tinted optical filters, solar receiver sub-dials, and volumetric beams.
 */
import { segmentEndpoints } from '@/math/geometry.js';
import { createBrassGradient, createLinearBrass } from './ProceduralTextures.js';

export class OpticsRenderer {
  /**
   * Draw an ornate antique sun-lantern emitter with golden focus cone.
   */
  drawEmitter(ctx, emitter, time) {
    const pulse = 0.86 + Math.sin(time * 3.4) * 0.14;
    ctx.save();
    ctx.translate(emitter.x, emitter.y);
    ctx.rotate(emitter.angle);

    // Soft ambient radiance halo
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
    aura.addColorStop(0, `rgba(255, 214, 108, ${0.38 * pulse})`);
    aura.addColorStop(0.5, `rgba(232, 148, 32, ${0.14 * pulse})`);
    aura.addColorStop(1, 'rgba(232, 148, 32, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();

    // Soft shadow beneath emitter housing
    ctx.beginPath();
    ctx.arc(4, 6, 33, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();

    // Outer scalloped brass base ring
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, 32);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fae19e';
    ctx.stroke();

    // Decorative cooling fins around housing
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#3b2207';
      ctx.fill();
    }

    // Collimating brass aperture barrel
    ctx.fillStyle = createLinearBrass(ctx, 10, -13, 10, 13);
    ctx.beginPath();
    ctx.roundRect(10, -13, 25, 26, 4);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fae19e';
    ctx.stroke();

    // Recessed incandescent lens slit
    ctx.fillStyle = '#fff9e0';
    ctx.shadowColor = emitter.color ?? '#ffcb57';
    ctx.shadowBlur = 16 * pulse;
    ctx.beginPath();
    ctx.roundRect(31, -7, 5, 14, 2);
    ctx.fill();

    // Central molten solar core
    ctx.shadowBlur = 24 * pulse;
    const core = ctx.createRadialGradient(-2, -2, 1, 0, 0, 16);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.55, '#ffe494');
    core.addColorStop(1, '#e89220');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Tiny reticle ring on the sun dome
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw a recessed pocket-watch solar receiver dial with radial charge arc and bloom burst.
   */
  drawReceiver(ctx, receiver, time) {
    const { x, y, radius, charge = 0, lit = false } = receiver;
    const outer = radius + 11;

    ctx.save();

    // Radiant activation bloom behind dial when illuminated
    if (charge > 0) {
      const pulse = 0.85 + Math.sin(time * 6) * 0.15;
      const glow = ctx.createRadialGradient(x, y, radius * 0.4, x, y, outer + 36);
      glow.addColorStop(0, `rgba(255, 224, 128, ${0.42 * charge * pulse})`);
      glow.addColorStop(0.55, `rgba(232, 146, 28, ${0.18 * charge * pulse})`);
      glow.addColorStop(1, 'rgba(232, 146, 28, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, outer + 36, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer beveled pocket-watch bezel
    ctx.beginPath();
    ctx.arc(x, y, outer, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, x, y, outer);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = lit ? '#fff5cc' : '#56360c';
    ctx.stroke();

    // Compass tick marks around outer bezel
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const major = i % 3 === 0;
      const r0 = outer - (major ? 7 : 4.5);
      ctx.strokeStyle = lit ? 'rgba(255, 245, 200, 0.72)' : 'rgba(56, 34, 8, 0.78)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
      ctx.lineTo(x + Math.cos(a) * (outer - 1.5), y + Math.sin(a) * (outer - 1.5));
      ctx.stroke();
    }

    // Dark recessed optical lens chamber
    const lens = ctx.createRadialGradient(x, y - 4, 2, x, y, radius);
    if (charge > 0) {
      lens.addColorStop(0, `rgba(255, 250, 224, ${0.42 + charge * 0.58})`);
      lens.addColorStop(0.5, `rgba(255, 198, 72, ${0.26 + charge * 0.58})`);
      lens.addColorStop(0.88, '#4e2e0c');
      lens.addColorStop(1, '#1c1005');
    } else {
      lens.addColorStop(0, '#443220');
      lens.addColorStop(0.75, '#1e140b');
      lens.addColorStop(1, '#0d0703');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = lens;
    ctx.fill();

    // Sun-rune star emblem inside dial
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * (lit ? 0.6 : 0.08));
    ctx.strokeStyle = lit
      ? `rgba(255, 250, 224, ${0.72 + Math.sin(time * 8) * 0.2})`
      : 'rgba(232, 190, 102, 0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const inner = i % 2 === 0 ? radius * 0.25 : radius * 0.42;
      const outerRay = i % 2 === 0 ? radius * 0.72 : radius * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * outerRay, Math.sin(a) * outerRay);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Radial golden charge arc + traveling spark head
    if (charge > 0) {
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + Math.PI * 2 * charge;
      ctx.save();
      ctx.strokeStyle = '#ffdf80';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#ffcb57';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(x, y, radius + 3, startAngle, endAngle);
      ctx.stroke();

      if (charge < 1) {
        const sx = x + Math.cos(endAngle) * (radius + 3);
        const sy = y + Math.sin(endAngle) * (radius + 3);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle glass dome reflection crescent
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.78, -Math.PI * 0.85, -Math.PI * 0.2);
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.22)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /**
   * Draw an interactive brass catoptric mirror seated on an engraved compass mount,
   * or a fixed wall-bolted antique brass reflector when `rotatable === false`.
   */
  drawMirror(ctx, mirror, hovered, selected, isHit = false) {
    const { p1, p2 } = segmentEndpoints(mirror.x, mirror.y, mirror.length, mirror.angle);
    const dialR = mirror.length * 0.54;
    const isFixed = mirror.rotatable === false || mirror.fixed;

    ctx.save();

    if (!isFixed) {
      // Engraved brass azimuth compass mount beneath rotatable mirror
      ctx.save();
      ctx.translate(mirror.x, mirror.y);
      ctx.beginPath();
      ctx.arc(0, 0, dialR, 0, Math.PI * 2);
      ctx.fillStyle =
        hovered || selected
          ? 'rgba(255, 206, 98, 0.08)'
          : 'rgba(18, 11, 5, 0.24)';
      ctx.fill();
      ctx.lineWidth = selected ? 1.8 : 1;
      ctx.strokeStyle = selected
        ? 'rgba(255, 224, 132, 0.65)'
        : hovered
          ? 'rgba(250, 225, 158, 0.38)'
          : 'rgba(232, 190, 102, 0.16)';
      ctx.stroke();

      // Fine 15° tick marks on the gimbal ring
      for (let i = 0; i < 24; i += 1) {
        const a = (i / 24) * Math.PI * 2;
        const major = i % 6 === 0;
        const inner = dialR - (major ? 8 : 4.5);
        ctx.strokeStyle = selected
          ? 'rgba(255, 232, 162, 0.52)'
          : 'rgba(232, 190, 102, 0.2)';
        ctx.lineWidth = major ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * dialR, Math.sin(a) * dialR);
        ctx.stroke();
      }

      if (selected) {
        ctx.strokeStyle = 'rgba(255, 224, 132, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, dialR + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    } else {
      // Fixed antique reflector diamond anchor bracket
      ctx.save();
      ctx.translate(mirror.x, mirror.y);
      ctx.rotate(mirror.angle + Math.PI / 4);
      ctx.fillStyle = 'rgba(92, 58, 18, 0.55)';
      ctx.strokeStyle = 'rgba(232, 190, 102, 0.32)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.strokeRect(-16, -16, 32, 32);
      ctx.restore();
    }

    // Mirror drop shadow
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(p1.x + 3, p1.y + 5);
    ctx.lineTo(p2.x + 3, p2.y + 5);
    ctx.stroke();

    // Beveled antique brass backing bar (bronze patina tint for fixed reflectors)
    ctx.strokeStyle = isFixed ? '#4b3818' : '#6c4712';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = isFixed ? '#9b7c46' : '#d39e42';
    ctx.lineWidth = 10.5;
    ctx.stroke();

    // Silvered mercury-glass reflective face (bright golden edge glow when struck by beam!)
    ctx.strokeStyle = isHit || hovered || selected ? '#fffaf0' : '#dcedf5';
    ctx.lineWidth = 5.5;
    ctx.shadowColor = isHit ? '#ffcb57' : selected ? '#ffcb57' : 'rgba(220, 238, 248, 0.55)';
    ctx.shadowBlur = isHit ? 18 : hovered || selected ? 16 : 7;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Fine white highlight filament along mirror edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Ornate corner brass end-caps (square bolted caps for fixed reflectors)
    for (const p of [p1, p2]) {
      ctx.beginPath();
      if (isFixed) {
        ctx.rect(p.x - 7, p.y - 7, 14, 14);
      } else {
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      }
      ctx.fillStyle = createBrassGradient(ctx, p.x, p.y, 9);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#2d1905';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isHit || hovered || selected ? '#fff5cc' : '#3a2106';
      ctx.fill();
    }

    // Center gimbal pivot pin (sapphire plumb-bob emblem for gravity-driven mirrors)
    ctx.beginPath();
    ctx.arc(mirror.x, mirror.y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, mirror.x, mirror.y, 7.5);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = mirror.gravityMirror ? '#9be0ff' : '#2d1905';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mirror.x, mirror.y, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = mirror.gravityMirror
      ? '#69c8ff'
      : isFixed
        ? '#9b7c46'
        : selected
          ? '#ffffff'
          : '#ffcf66';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw a dichroic crystal beam splitter bar with compass mount when rotatable.
   */
  drawSplitter(ctx, splitter, hovered = false, selected = false, isHit = false) {
    const { p1, p2 } = segmentEndpoints(splitter.x, splitter.y, splitter.length, splitter.angle);
    const dialR = splitter.length * 0.54;

    ctx.save();

    if (splitter.rotatable !== false) {
      ctx.save();
      ctx.translate(splitter.x, splitter.y);
      ctx.beginPath();
      ctx.arc(0, 0, dialR, 0, Math.PI * 2);
      ctx.strokeStyle = selected
        ? 'rgba(170, 232, 255, 0.72)'
        : hovered
          ? 'rgba(170, 232, 255, 0.4)'
          : 'rgba(170, 232, 255, 0.16)';
      ctx.lineWidth = selected ? 1.8 : 1;
      ctx.stroke();
      if (selected) {
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, dialR + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Translucent dichroic prism bar
    ctx.lineCap = 'round';
    ctx.strokeStyle = isHit
      ? 'rgba(255, 224, 132, 0.42)'
      : 'rgba(130, 215, 255, 0.28)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    ctx.strokeStyle = isHit || selected || hovered ? '#f4fbff' : '#b7e7ff';
    ctx.lineWidth = 6.5;
    ctx.shadowColor = isHit ? '#ffdf80' : '#7ad6ff';
    ctx.shadowBlur = isHit ? 18 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Fine internal facet line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Brass prism clamps on ends
    for (const p of [p1, p2]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(ctx, p.x, p.y, 8);
      ctx.fill();
      ctx.strokeStyle = '#2d1905';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Center diamond prism jewel
    ctx.save();
    ctx.translate(splitter.x, splitter.y);
    ctx.rotate(splitter.angle + Math.PI / 4);
    ctx.fillStyle = isHit ? '#fff5c8' : '#b9ecff';
    ctx.strokeStyle = '#fae19e';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();

    ctx.restore();
  }

  /**
   * Draw an interconnected optical relay turret that re-emits a full-intensity beam
   * when struck by light of its matching color.
   */
  drawRelay(ctx, relay, time) {
    const { x, y, radius = 22, lit = false, outputAngle = 0 } = relay;
    const tint = relay.outputColor ?? relay.requiredColor ?? '#ffcb57';
    const pulse = lit ? 0.8 + Math.sin(time * 8) * 0.2 : 0.45;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(outputAngle);

    if (lit) {
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, radius + 24);
      aura.addColorStop(0, `${this._hexToRgbaPrefix(tint)} ${0.42 * pulse})`);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Brass emitting barrel nozzle pointing along outputAngle
    ctx.fillStyle = createLinearBrass(ctx, 4, -8, 4, 8);
    ctx.strokeStyle = lit ? '#fff5cc' : '#4a2d0a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(6, -8, radius, 16, 3);
    ctx.fill();
    ctx.stroke();

    // Multi-ring brass turret housing
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, radius);
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = lit ? '#fff8d6' : tint;
    ctx.stroke();

    // Color-coded crystal core
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
    ctx.fillStyle = lit ? tint : '#1a120b';
    ctx.shadowColor = tint;
    ctx.shadowBlur = lit ? 16 : 4;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (lit) {
      ctx.beginPath();
      ctx.arc(-2, -2, radius * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draw a tinted stained-glass optical filter (for future levels).
   */
  drawFilter(ctx, filter) {
    const { p1, p2 } = segmentEndpoints(filter.x, filter.y, filter.length, filter.angle);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = filter.color ?? '#69c8ff';
    ctx.lineWidth = 9;
    ctx.shadowColor = filter.color ?? '#69c8ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Multi-pass volumetric golden sunbeams with animated traveling photon pulses
   * and crisp starburst contact flares.
   */
  drawBeams(ctx, beams, time) {
    if (!beams || beams.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const shimmer = 0.9 + Math.sin(time * 5.2) * 0.1;

    for (const seg of beams) {
      const alpha = Math.max(0.16, seg.intensity) * shimmer;
      const isGolden = !seg.color || seg.color === '#ffcb57';
      const glowOuter = isGolden ? 'rgba(255, 178, 48,' : this._hexToRgbaPrefix(seg.color);
      const glowMid = isGolden ? 'rgba(255, 218, 112,' : this._hexToRgbaPrefix(seg.color);

      // Pass 1: wide atmospheric bloom
      ctx.strokeStyle = `${glowOuter} ${0.18 * alpha})`;
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo(seg.start.x, seg.start.y);
      ctx.lineTo(seg.end.x, seg.end.y);
      ctx.stroke();

      // Pass 2: rich golden shaft
      ctx.strokeStyle = `${glowMid} ${0.52 * alpha})`;
      ctx.lineWidth = 9;
      ctx.stroke();

      // Pass 3: incandescent ivory filament core
      ctx.strokeStyle = `rgba(255, 250, 228, ${0.96 * alpha})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Pass 4: animated photon pulse & directional flow chevrons along beam direction
      const dx = seg.end.x - seg.start.x;
      const dy = seg.end.y - seg.start.y;
      const segLen = seg.length ?? Math.hypot(dx, dy);
      if (segLen > 32) {
        const beamAngle = Math.atan2(dy, dx);
        const speed = 210;
        const count = Math.max(1, Math.floor(segLen / 180));
        for (let i = 0; i < count; i += 1) {
          const t = ((time * speed + i * (segLen / count)) % segLen) / segLen;
          const px = seg.start.x + dx * t;
          const py = seg.start.y + dy * t;
          const sparkle = ctx.createRadialGradient(px, py, 0.5, px, py, 11);
          sparkle.addColorStop(0, `rgba(255, 255, 240, ${0.8 * alpha})`);
          sparkle.addColorStop(0.5, `${glowMid} ${0.35 * alpha})`);
          sparkle.addColorStop(1, 'rgba(255, 180, 40, 0)');
          ctx.fillStyle = sparkle;
          ctx.beginPath();
          ctx.arc(px, py, 11, 0, Math.PI * 2);
          ctx.fill();

          // Subtle directional light chevron
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(beamAngle);
          ctx.strokeStyle = `rgba(255, 248, 220, ${0.46 * alpha})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-4, -4.5);
          ctx.lineTo(3, 0);
          ctx.lineTo(-4, 4.5);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Pass 5: radiant starburst flare on reflection / impact
      if (seg.hitType) {
        this._drawContactFlare(ctx, seg.end.x, seg.end.y, alpha, time, glowMid);
      }
    }

    ctx.restore();
  }

  _drawContactFlare(ctx, x, y, alpha, time, colorPrefix) {
    const size = 22 + Math.sin(time * 9 + x * 0.02) * 3;
    const flare = ctx.createRadialGradient(x, y, 1, x, y, size);
    flare.addColorStop(0, `rgba(255, 252, 236, ${0.95 * alpha})`);
    flare.addColorStop(0.38, `${colorPrefix} ${0.52 * alpha})`);
    flare.addColorStop(1, 'rgba(255, 180, 40, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();

    // Fine 4-point optical glint cross
    ctx.strokeStyle = `rgba(255, 250, 224, ${0.65 * alpha})`;
    ctx.lineWidth = 1.2;
    const arm = 12;
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.stroke();
  }

  _hexToRgbaPrefix(hex) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 'rgba(255, 214, 102,';
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b},`;
  }
}
