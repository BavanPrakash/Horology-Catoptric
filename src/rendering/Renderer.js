import { WORLD } from '@/core/constants.js';
import { segmentEndpoints } from '@/math/geometry.js';
import {
  createBrassGradient,
  drawGear,
  drawWatchDialBackdrop,
} from './ProceduralTextures.js';

/**
 * Layered HTML5 Canvas renderer for Horology Catoptric.
 */
export class Renderer {
  constructor() {
    this.dustMotes = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 197) % WORLD.WIDTH) + 12,
      y: ((i * 131) % WORLD.HEIGHT) + 12,
      r: 1 + (i % 3) * 0.75,
      speedY: -5 - (i % 5) * 2.2,
      phase: i * 0.7,
    }));
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} frameState
   */
  render(ctx, frameState) {
    const { level, beams, time, hoveredMirrorId, selectedMirrorId } = frameState;

    drawWatchDialBackdrop(ctx, time);

    if (!level) return;

    // Interlocking brass gears beneath the optical plane
    const anyLit = level.receivers.some((r) => r.charge > 0.15);
    for (const gear of level.gears) {
      drawGear(ctx, gear, anyLit && Math.abs(gear.angularVelocity) > 0.01);
    }

    // Structural brass walls / escapement bulkheads
    for (const wall of level.walls) {
      this._drawWall(ctx, wall);
    }

    // Solar receivers (dials)
    for (const receiver of level.receivers) {
      this._drawReceiver(ctx, receiver, time);
    }

    // Optical sunbeams
    this._drawBeams(ctx, beams, time);

    // Sunbeam emitters
    for (const emitter of level.emitters) {
      this._drawEmitter(ctx, emitter, time);
    }

    // Interactive brass mirrors
    for (const mirror of level.mirrors) {
      this._drawMirror(
        ctx,
        mirror,
        mirror.id === hoveredMirrorId,
        mirror.id === selectedMirrorId
      );
    }

    // Atmospheric golden dust motes
    this._drawDustMotes(ctx, time);
  }

  _drawWall(ctx, wall) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#120a05';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(wall.p1.x, wall.p1.y);
    ctx.lineTo(wall.p2.x, wall.p2.y);
    ctx.stroke();

    ctx.strokeStyle = '#8b6120';
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(250, 225, 158, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // End rivets
    for (const p of [wall.p1, wall.p2]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(ctx, p.x, p.y, 10);
      ctx.fill();
      ctx.strokeStyle = '#3d2508';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawEmitter(ctx, emitter, time) {
    const pulse = 0.85 + Math.sin(time * 3.5) * 0.15;
    ctx.save();
    ctx.translate(emitter.x, emitter.y);
    ctx.rotate(emitter.angle);

    // Brass sun-lantern housing
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, 32);
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fae19e';
    ctx.stroke();

    // Aperture barrel
    ctx.fillStyle = '#5c3c11';
    ctx.fillRect(10, -11, 22, 22);
    ctx.strokeStyle = '#e8be66';
    ctx.strokeRect(10, -11, 22, 22);

    // Glowing solar core
    ctx.shadowColor = emitter.color;
    ctx.shadowBlur = 22 * pulse;
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawReceiver(ctx, receiver, time) {
    const { x, y, radius, charge = 0, lit = false } = receiver;
    ctx.save();

    // Outer brass bezel
    ctx.beginPath();
    ctx.arc(x, y, radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, x, y, radius + 7);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = lit ? '#fff3c4' : '#5e3d11';
    ctx.stroke();

    // Dark dial lens well
    const lensGrad = ctx.createRadialGradient(x, y, 2, x, y, radius);
    if (charge > 0) {
      lensGrad.addColorStop(0, `rgba(255, 248, 214, ${0.4 + charge * 0.6})`);
      lensGrad.addColorStop(0.55, `rgba(255, 198, 72, ${0.25 + charge * 0.55})`);
      lensGrad.addColorStop(1, '#2a1a0b');
    } else {
      lensGrad.addColorStop(0, '#3a2c1c');
      lensGrad.addColorStop(1, '#120b05');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = lensGrad;
    ctx.fill();

    // Radial charge ring
    if (charge > 0) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      ctx.strokeStyle = '#ffdf80';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ffcb57';
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Center crosshair / sun rune
    ctx.strokeStyle = lit
      ? `rgba(255, 250, 224, ${0.7 + Math.sin(time * 8) * 0.25})`
      : 'rgba(232, 190, 102, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  _drawMirror(ctx, mirror, hovered, selected) {
    const { p1, p2 } = segmentEndpoints(mirror.x, mirror.y, mirror.length, mirror.angle);
    ctx.save();

    // Subtle selection halo
    if (hovered || selected) {
      ctx.beginPath();
      ctx.arc(mirror.x, mirror.y, mirror.length * 0.54, 0, Math.PI * 2);
      ctx.strokeStyle = selected
        ? 'rgba(255, 217, 112, 0.55)'
        : 'rgba(250, 225, 158, 0.28)';
      ctx.lineWidth = selected ? 2 : 1.25;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Brass backing cradle
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#5c3c11';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Gleaming reflective glass face
    ctx.strokeStyle = hovered || selected ? '#fff6de' : '#d8ebf2';
    ctx.lineWidth = 6;
    ctx.shadowColor = selected ? '#ffcb57' : 'rgba(216, 235, 242, 0.5)';
    ctx.shadowBlur = hovered || selected ? 14 : 6;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Corner brass caps
    for (const p of [p1, p2]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(ctx, p.x, p.y, 7.5);
      ctx.fill();
      ctx.strokeStyle = '#3d2508';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Center pivot pin
    ctx.beginPath();
    ctx.arc(mirror.x, mirror.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = selected ? '#fff3c4' : '#e8be66';
    ctx.fill();
    ctx.strokeStyle = '#3d2508';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  _drawBeams(ctx, beams, time) {
    if (!beams || beams.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const shimmer = 0.92 + Math.sin(time * 5.2) * 0.08;

    for (const seg of beams) {
      const alpha = Math.max(0.15, seg.intensity) * shimmer;

      // Wide golden atmospheric bloom
      ctx.strokeStyle = `rgba(255, 190, 62, ${0.2 * alpha})`;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(seg.start.x, seg.start.y);
      ctx.lineTo(seg.end.x, seg.end.y);
      ctx.stroke();

      // Mid sunbeam shaft
      ctx.strokeStyle = `rgba(255, 214, 102, ${0.58 * alpha})`;
      ctx.lineWidth = 7;
      ctx.stroke();

      // Hot ivory filament core
      ctx.strokeStyle = `rgba(255, 249, 224, ${0.95 * alpha})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Specular contact flare at mirror / receiver bounce
      if (seg.hitType) {
        const flare = ctx.createRadialGradient(
          seg.end.x,
          seg.end.y,
          1,
          seg.end.x,
          seg.end.y,
          18
        );
        flare.addColorStop(0, `rgba(255, 250, 228, ${0.9 * alpha})`);
        flare.addColorStop(0.45, `rgba(255, 200, 74, ${0.45 * alpha})`);
        flare.addColorStop(1, 'rgba(255, 180, 40, 0)');
        ctx.fillStyle = flare;
        ctx.beginPath();
        ctx.arc(seg.end.x, seg.end.y, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  _drawDustMotes(ctx, time) {
    ctx.save();
    for (const mote of this.dustMotes) {
      const x = mote.x + Math.sin(time * 0.6 + mote.phase) * 14;
      const y = ((mote.y + time * mote.speedY) % WORLD.HEIGHT + WORLD.HEIGHT) % WORLD.HEIGHT;
      const twinkle = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.9 + mote.phase));
      ctx.fillStyle = `rgba(255, 226, 150, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(x, y, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
