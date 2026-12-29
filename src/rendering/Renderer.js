import { GAME_STATES } from '@/core/constants.js';
import { AtmosphericLayer } from './AtmosphericLayer.js';
import { ChamberRenderer } from './ChamberRenderer.js';
import { EndingSequence } from './EndingSequence.js';
import { HazardRenderer } from './HazardRenderer.js';
import { MechanicalRenderer } from './MechanicalRenderer.js';
import { OpticsRenderer } from './OpticsRenderer.js';
import { ParticleSystem } from './ParticleSystem.js';
import { PlayerRenderer } from './PlayerRenderer.js';
import { ProceduralTextures } from './ProceduralTextures.js';

/**
 * Layered HTML5 Canvas compositor for Horology Catoptric.
 */
export class Renderer {
  constructor() {
    this.textures = new ProceduralTextures();
    this.atmosphere = new AtmosphericLayer();
    this.chamber = new ChamberRenderer();
    this.ending = new EndingSequence();
    this.hazards = new HazardRenderer();
    this.mechanics = new MechanicalRenderer();
    this.optics = new OpticsRenderer();
    this.particles = new ParticleSystem();
    this.playerRenderer = new PlayerRenderer();
    // Reusable scratch collections to avoid per-frame GC allocations at 60 FPS
    this._hitIdSet = new Set();
    this._opticsScratch = [];
    this._lastTime = null;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} frameState
   */
  render(ctx, frameState) {
    const {
      level,
      beams,
      time,
      shakeIntensity = 0,
      hoveredMirrorId,
      selectedMirrorId,
      player,
      objectives,
    } = frameState;

    ctx.save();
    if (shakeIntensity > 0.01) {
      const mag = shakeIntensity * 6.5;
      ctx.translate(
        Math.sin(time * 95) * mag,
        Math.cos(time * 112) * mag
      );
    }

    // 1 & 2. Atmospheric antique mechanical world
    this.atmosphere.drawBackground(ctx, time, this.textures);

    if (level) {
      // 3. Chamber floor drafting plates, conduits, starting alcove & companion pinions
      this.chamber.drawEnvironment(ctx, level, time);
      this.chamber.drawObjectiveBeacon(ctx, objectives, level, time);

      // 4. Interlocking brass gears beneath the optical plane
      const anyPowered = level.receivers.some((r) => r.charge > 0.12);
      for (const gear of level.gears) {
        const active = anyPowered && Math.abs(gear.angularVelocity) > 0.01;
        this.mechanics.drawGear(ctx, gear, active, time);
      }

      // 4. Structural brass walls / escapement bulkheads, gates, plates, weights & bezel glow
      for (const wall of level.walls) {
        this.mechanics.drawWall(ctx, wall);
      }
      for (const plate of level.pressurePlates ?? []) {
        this.mechanics.drawPressurePlate(ctx, plate, time);
      }
      for (const pad of level.gravityPads ?? []) {
        this.mechanics.drawGravityPad(ctx, pad, time);
      }
      for (const weight of level.weights ?? []) {
        this.mechanics.drawWeight(ctx, weight);
      }
      for (const gate of level.gates ?? []) {
        this.mechanics.drawGate(ctx, gate, time);
      }
      // Build reusable optics list & hit ID set once per frame (zero GC churn)
      this._opticsScratch.length = 0;
      for (const m of level.mirrors) this._opticsScratch.push(m);
      for (const s of level.splitters ?? []) this._opticsScratch.push(s);

      // Draw subtle mechanical coupling cables between linked mirrors
      for (const opt of this._opticsScratch) {
        if (!opt.coupledTo) continue;
        const target = this._opticsScratch.find((item) => item.id === opt.coupledTo);
        if (!target) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 190, 102, 0.34)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(opt.x, opt.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (player) {
        this.playerRenderer.drawBoundaryGlow(ctx, player, level.bounds);
      }

      this._hitIdSet.clear();
      for (const id of level.hitElementIds ?? []) {
        this._hitIdSet.add(id);
      }

      // 5. Solar receiver sub-dials & auxiliary optical elements
      for (const receiver of level.receivers) {
        this.optics.drawReceiver(ctx, receiver, time);
      }
      for (const splitter of level.splitters ?? []) {
        this.optics.drawSplitter(
          ctx,
          splitter,
          splitter.id === hoveredMirrorId,
          splitter.id === selectedMirrorId,
          this._hitIdSet.has(splitter.id)
        );
      }
      for (const filter of level.filters ?? []) {
        this.optics.drawFilter(ctx, filter);
      }
      for (const relay of level.relays ?? []) {
        this.optics.drawRelay(ctx, relay, time);
      }

      // 6. Volumetric golden sunbeams & contact flares
      this.optics.drawBeams(ctx, beams, time);

      // 7. Interaction tether, sunbeam emitters & rotatable gimballed brass mirrors
      if (player) {
        this.playerRenderer.drawInteractionTether(ctx, player, this._opticsScratch, time);
      }
      for (const emitter of level.emitters) {
        this.optics.drawEmitter(ctx, emitter, time);
      }
      for (const mirror of level.mirrors) {
        this.optics.drawMirror(
          ctx,
          mirror,
          mirror.id === hoveredMirrorId,
          mirror.id === selectedMirrorId,
          this._hitIdSet.has(mirror.id)
        );
      }

      // 8. Moving mainspring clockwork hazards, tension gauge & gravity clock dial
      this.hazards.drawHazards(ctx, level.hazards, time);
      this.hazards.drawMainspringGauge(ctx, level.mainspring, time);
      this.hazards.drawGravityClock(
        ctx,
        level.gravityClock,
        level.gravity,
        time,
        level.mainspring ? -96 : 0
      );

      // 9. Playable glowing brass automaton & subtle diegetic interaction prompt
      if (player) {
        this.playerRenderer.drawPlayer(ctx, player, time);
        this.chamber.drawDiegeticPrompt(ctx, player, level, time, objectives);
      }
    }

    // 10. Active particle bursts & shockwave ripples
    if (this._lastTime !== null) {
      const dt = Math.min(0.05, Math.max(0, time - this._lastTime));
      this.particles.update(dt);
    }
    this._lastTime = time;
    this.particles.render(ctx);

    // 11. Foreground dust, bokeh, patina grain & warm vignette
    const dustIntensity = level?.receivers?.some((r) => r.lit) ? 1.25 : 1;
    this.atmosphere.drawForeground(ctx, time, this.textures, dustIntensity);

    // Celebratory golden sunburst nova & harmonic chime rings on final campaign victory
    if (frameState.state === GAME_STATES.VICTORY) {
      this.ending.render(ctx, time);
    }

    // Subtle warm crimson-gold impact flash when struck by a mainspring hazard
    if (shakeIntensity > 0.05) {
      ctx.fillStyle = `rgba(210, 68, 36, ${shakeIntensity * 0.22})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    ctx.restore();
  }
}
