/**
 * Modular architectural renderer for playable antique watch-case chambers.
 * Draws recessed brass floor plates, etched optical rails, energy conduits that
 * illuminate with solar charge, illuminated starting alcove pad, companion
 * pocket-watch pinions, engraved plaques, and diegetic interaction prompts.
 */
import { createBrassGradient } from './ProceduralTextures.js';

export class ChamberRenderer {
  /**
   * Draw chamber environment floor architecture beneath interactive machinery.
   */
  drawEnvironment(ctx, level, time) {
    const env = level?.environment;
    if (!env) return;

    // 1. Recessed engraved brass drafting plates
    for (const plate of env.plates ?? []) {
      this._drawFloorPlate(ctx, plate);
    }

    // 2. Ambient chamber companion gears softly turning behind the puzzle plane
    for (const gear of env.ambientGears ?? []) {
      this._drawAmbientPinion(ctx, gear, time);
    }

    // 3. Subtle brass drafting rails guiding optical sightlines
    for (const rail of env.rails ?? []) {
      this._drawDraftingRail(ctx, rail);
    }

    // 4. Ornamental bulkhead arches
    for (const arch of env.arches ?? []) {
      this._drawArchMount(ctx, arch);
    }

    // 5. Engraved golden energy conduits driven by solar receivers
    const receiversById = new Map((level.receivers ?? []).map((r) => [r.id, r]));
    for (const conduit of env.conduits ?? []) {
      const charge = conduit.drivenBy ? (receiversById.get(conduit.drivenBy)?.charge ?? 0) : 0;
      this._drawConduit(ctx, conduit.points, charge, time);
    }

    // 6. Illuminated starting alcove pad marking the player's entry position
    if (env.spawnPad) {
      this._drawSpawnPad(ctx, env.spawnPad, time);
    }

    // 7. Engraved brass chamber plaque near bottom-left bezel
    if (env.plaqueTitle) {
      this._drawPlaque(ctx, env.plaqueTitle);
    }
  }

  /**
   * Draw a gentle pulsing golden beacon around the current active objective target
   * to guide players gradually without distracting text walls.
   */
  drawObjectiveBeacon(ctx, objectives, level, time) {
    if (!objectives || !level) return;
    const active = objectives.find((o) => o.active && !o.done);
    if (!active?.targetId) return;

    const target = [
      ...(level.mirrors ?? []),
      ...(level.splitters ?? []),
      ...(level.receivers ?? []),
    ].find((item) => item.id === active.targetId);
    if (!target) return;

    const baseR = target.radius ? target.radius + 18 : target.length * 0.56 + 10;
    const expand = (time * 18) % 24;
    const alpha = Math.max(0, 1 - expand / 24) * 0.45;

    ctx.save();
    ctx.strokeStyle = `rgba(255, 222, 128, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, baseR + expand, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draw a subtle floating diegetic key prompt near the nearest rotatable mirror/splitter.
   */
  drawDiegeticPrompt(ctx, player, level, time, objectives = []) {
    if (!player?.nearestMirrorId || !level) return;
    const target = [...(level.mirrors ?? []), ...(level.splitters ?? [])].find(
      (item) => item.id === player.nearestMirrorId
    );
    if (!target) return;

    const isTeachingReflect = objectives.some((o) => o.active && o.type === 'hit_element');
    const text = isTeachingReflect ? 'Q / E · DRAG' : 'Q / E';
    const bob = Math.sin(time * 4) * 2.5;
    const px = target.x;
    const py = target.y - target.length * 0.56 - 22 + bob;

    ctx.save();
    ctx.font = '600 11px "Cinzel", Georgia, serif';
    const metrics = ctx.measureText(text);
    const w = metrics.width + 18;
    const h = 22;

    ctx.fillStyle = 'rgba(20, 12, 5, 0.86)';
    ctx.strokeStyle = 'rgba(250, 224, 152, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px - w * 0.5, py - h * 0.5, w, h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px, py + 0.5);
    ctx.restore();
  }

  _drawFloorPlate(ctx, plate) {
    const { x, y, width, height, label } = plate;
    ctx.save();
    ctx.fillStyle = 'rgba(38, 24, 11, 0.36)';
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.2)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 10);
    ctx.fill();
    ctx.stroke();

    // Fine inset bevel
    ctx.strokeStyle = 'rgba(250, 224, 152, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 7, y + 7, width - 14, height - 14, 6);
    ctx.stroke();

    // Corner mounting screws
    const corners = [
      [x + 12, y + 12],
      [x + width - 12, y + 12],
      [x + 12, y + height - 12],
      [x + width - 12, y + height - 12],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = createBrassGradient(ctx, cx, cy, 3.5);
      ctx.fill();
    }

    if (label) {
      ctx.fillStyle = 'rgba(232, 190, 102, 0.32)';
      ctx.font = '600 10px "Cinzel", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + 22, y + 14);
    }
    ctx.restore();
  }

  _drawAmbientPinion(ctx, gear, time) {
    const { x, y, radius, teeth, speed } = gear;
    const outerR = radius + 4;
    const innerR = radius - 5;
    const step = (Math.PI * 2) / teeth;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * speed);
    ctx.globalAlpha = 0.24;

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
    ctx.fillStyle = '#966b28';
    ctx.fill();
    ctx.strokeStyle = '#e8be66';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#1b1109';
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _drawDraftingRail(ctx, rail) {
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.13)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(rail.p1.x, rail.p1.y);
    ctx.lineTo(rail.p2.x, rail.p2.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawArchMount(ctx, arch) {
    ctx.save();
    ctx.translate(arch.x, arch.y);
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, arch.radius, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, arch.radius - 10, Math.PI, 0);
    ctx.strokeStyle = 'rgba(250, 224, 152, 0.14)';
    ctx.stroke();
    ctx.restore();
  }

  _drawConduit(ctx, points, charge, time) {
    if (!points || points.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i].x, points[i].y);
      }
    };

    // Recessed iron conduit groove
    tracePath();
    ctx.strokeStyle = '#120a05';
    ctx.lineWidth = 9;
    ctx.stroke();

    // Brass pipe edges
    tracePath();
    ctx.strokeStyle = 'rgba(182, 131, 46, 0.45)';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Glowing molten gold flow when linked receiver is charging / lit
    if (charge > 0.02) {
      const pulse = 0.8 + Math.sin(time * 7) * 0.2;
      tracePath();
      ctx.strokeStyle = `rgba(255, 206, 86, ${0.42 * charge * pulse})`;
      ctx.lineWidth = 9;
      ctx.shadowColor = '#ffcb57';
      ctx.shadowBlur = 14;
      ctx.stroke();

      tracePath();
      ctx.strokeStyle = `rgba(255, 248, 212, ${0.85 * charge * pulse})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  _drawSpawnPad(ctx, pad, time) {
    const { x, y, radius, label } = pad;
    const pulse = 0.72 + Math.sin(time * 2.6) * 0.28;

    ctx.save();
    ctx.translate(x, y);

    // Warm welcome aura on the watch mainplate
    const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, radius + 24);
    halo.addColorStop(0, `rgba(255, 212, 112, ${0.2 * pulse})`);
    halo.addColorStop(0.6, `rgba(202, 138, 38, ${0.08 * pulse})`);
    halo.addColorStop(1, 'rgba(202, 138, 38, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 24, 0, Math.PI * 2);
    ctx.fill();

    // Outer engraved brass ring
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(28, 17, 8, 0.56)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(242, 200, 108, ${0.46 + 0.16 * pulse})`;
    ctx.stroke();

    // Inner compass ticks
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const major = i % 3 === 0;
      ctx.strokeStyle = major
        ? 'rgba(250, 224, 152, 0.5)'
        : 'rgba(232, 190, 102, 0.22)';
      ctx.lineWidth = major ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius - (major ? 10 : 6)), Math.sin(a) * (radius - (major ? 10 : 6)));
      ctx.lineTo(Math.cos(a) * (radius - 2), Math.sin(a) * (radius - 2));
      ctx.stroke();
    }

    // Subtle rotating inner ring
    ctx.save();
    ctx.rotate(time * 0.25);
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(255, 224, 142, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (label) {
      ctx.fillStyle = 'rgba(250, 224, 152, 0.42)';
      ctx.font = '600 9px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, 0, radius + 8);
    }

    ctx.restore();
  }

  _drawPlaque(ctx, title) {
    ctx.save();
    ctx.font = '600 10px "Cinzel", Georgia, serif';
    const w = Math.max(190, ctx.measureText(title).width + 32);
    const h = 24;
    const x = 56;
    const y = 638;

    ctx.fillStyle = 'rgba(26, 16, 8, 0.72)';
    ctx.strokeStyle = 'rgba(232, 190, 102, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(250, 224, 152, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, x + w * 0.5, y + h * 0.5 + 0.5);
    ctx.restore();
  }
}
