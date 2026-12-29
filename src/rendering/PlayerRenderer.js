/**
 * Renders the playable Horologist's Automaton — a miniature glowing antique
 * pocket-watch sprite with directional brass pointer, spark trail, precision
 * crosshair ring (Shift), and interaction tether to the nearest brass mirror.
 */
import { DEFAULT_WORLD_BOUNDS } from '@/math/collision.js';
import { createBrassGradient } from './ProceduralTextures.js';

export class PlayerRenderer {
  /**
   * Draw subtle environmental boundary shimmer when the player presses against the bezel.
   */
  drawBoundaryGlow(ctx, player, bounds = DEFAULT_WORLD_BOUNDS) {
    if (!player || (!player.boundaryHit && player.bumpFlash <= 0.05)) return;
    const alpha = Math.min(0.45, player.bumpFlash * 0.42);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 214, 112, ${alpha})`;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#ffcb57';
    ctx.shadowBlur = 12;
    ctx.strokeRect(
      bounds.minX,
      bounds.minY,
      bounds.maxX - bounds.minX,
      bounds.maxY - bounds.minY
    );
    ctx.restore();
  }

  /**
   * Draw a delicate glowing tether connecting the automaton to the nearest rotatable mirror.
   */
  drawInteractionTether(ctx, player, mirrors, time) {
    if (!player?.nearestMirrorId) return;
    const mirror = mirrors?.find((m) => m.id === player.nearestMirrorId);
    if (!mirror) return;

    const pulse = 0.55 + Math.sin(time * 5.2) * 0.25;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 132, ${0.42 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -time * 24;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(mirror.x, mirror.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small glowing prompt ring around the mirror center
    ctx.strokeStyle = `rgba(255, 232, 162, ${0.48 * pulse})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(mirror.x, mirror.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Render the glowing brass automaton and its luminous golden spark trail.
   */
  drawPlayer(ctx, player, time) {
    if (!player) return;

    const hoverY = Math.sin(player.bobPhase) * (player.moving ? 1.6 : 2.1);
    const px = player.x;
    const py = player.y + hoverY;
    const r = player.radius;

    ctx.save();
    // Subtle shimmer flicker while invulnerable after a mainspring hazard hit
    if ((player.invulnerableTimer ?? 0) > 0) {
      ctx.globalAlpha = Math.sin(time * 28) > 0 ? 0.55 : 1;
    }

    // 1. Trailing golden spark motes behind the automaton
    if (player.trail.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const dot of player.trail) {
        const size = 2 + dot.life * 4.5;
        const g = ctx.createRadialGradient(dot.x, dot.y, 0.2, dot.x, dot.y, size * 2);
        g.addColorStop(0, `rgba(255, 246, 204, ${dot.life * 0.55})`);
        g.addColorStop(0.5, `rgba(255, 198, 74, ${dot.life * 0.25})`);
        g.addColorStop(1, 'rgba(255, 180, 40, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, size * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Soft floor lantern radiance pool
    const lantern = ctx.createRadialGradient(player.x, player.y, 4, player.x, player.y, 72);
    lantern.addColorStop(0, 'rgba(255, 218, 122, 0.28)');
    lantern.addColorStop(0.5, 'rgba(232, 148, 34, 0.1)');
    lantern.addColorStop(1, 'rgba(232, 148, 34, 0)');
    ctx.fillStyle = lantern;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 72, 0, Math.PI * 2);
    ctx.fill();

    // 3. Precision focus alignment reticle when Shift is held
    if (player.precisionMode) {
      const reticleR = r + 14;
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.strokeStyle = 'rgba(255, 232, 152, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, reticleR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (reticleR - 5), Math.sin(a) * (reticleR - 5));
        ctx.lineTo(Math.cos(a) * (reticleR + 6), Math.sin(a) * (reticleR + 6));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Soft ground contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 10, r * 0.85, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. Outer brass watch-body chassis
    ctx.save();
    ctx.translate(px, py);

    // Subtle rotating miniature crown ring
    ctx.save();
    ctx.rotate(time * (player.moving ? 2.6 : 0.8));
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = 'rgba(250, 224, 152, 0.72)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Directional brass compass pointer nib
    ctx.save();
    ctx.rotate(player.facing);
    ctx.fillStyle = '#fae19e';
    ctx.strokeStyle = '#3b2207';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r + 8, 0);
    ctx.lineTo(r - 2, -5.5);
    ctx.lineTo(r - 2, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Main circular antique brass hull
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = createBrassGradient(ctx, 0, 0, r);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = player.bumpFlash > 0.2 ? '#fff7d6' : '#fae19e';
    ctx.stroke();

    // Inner glowing amber lantern window
    const core = ctx.createRadialGradient(-2, -2, 1, 0, 0, r * 0.68);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.42, '#ffe494');
    core.addColorStop(0.78, '#e39022');
    core.addColorStop(1, '#582c07');
    ctx.fillStyle = core;
    ctx.shadowColor = '#ffcb57';
    ctx.shadowBlur = player.moving ? 18 : 12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Fine rotating clock-hand filigree inside the lantern core
    ctx.save();
    ctx.rotate(time * 1.4);
    ctx.strokeStyle = 'rgba(72, 38, 8, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.48, 0);
    ctx.stroke();
    ctx.restore();

    // Specular glass dome sheen
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, -Math.PI * 0.85, -Math.PI * 0.22);
    ctx.strokeStyle = 'rgba(255, 255, 245, 0.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }
}
