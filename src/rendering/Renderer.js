import { AtmosphericLayer } from './AtmosphericLayer.js';
import { MechanicalRenderer } from './MechanicalRenderer.js';
import { OpticsRenderer } from './OpticsRenderer.js';
import { PlayerRenderer } from './PlayerRenderer.js';
import { ProceduralTextures } from './ProceduralTextures.js';

/**
 * Layered HTML5 Canvas compositor for Horology Catoptric.
 *
 * Render order:
 *  1. Cached guilloché watch-case backdrop & corner brass filigree
 *  2. Distant skeleton gears, breathing mainspring, oscillating balance wheel, sunshafts
 *  3. Interactive interlocking brass gear train
 *  4. Structural riveted bulkheads / walls & boundary feedback glow
 *  5. Solar receiver sub-dials & optional splitters / optical filters
 *  6. Volumetric multi-pass golden sunbeams & starburst contact flares
 *  7. Interaction tether, sun-lantern emitters & gimballed brass catoptric mirrors
 *  8. Playable glowing clockwork automaton (player)
 *  9. Foreground golden dust motes, bokeh orbs, sepia patina grain & optical vignette
 */
export class Renderer {
  constructor() {
    this.textures = new ProceduralTextures();
    this.atmosphere = new AtmosphericLayer();
    this.mechanics = new MechanicalRenderer();
    this.optics = new OpticsRenderer();
    this.playerRenderer = new PlayerRenderer();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} frameState
   */
  render(ctx, frameState) {
    const { level, beams, time, hoveredMirrorId, selectedMirrorId, player } = frameState;

    // 1 & 2. Atmospheric antique mechanical world
    this.atmosphere.drawBackground(ctx, time, this.textures);

    if (level) {
      // 3. Interlocking brass gears beneath the optical plane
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
      for (const weight of level.weights ?? []) {
        this.mechanics.drawWeight(ctx, weight);
      }
      for (const gate of level.gates ?? []) {
        this.mechanics.drawGate(ctx, gate, time);
      }
      if (player) {
        this.playerRenderer.drawBoundaryGlow(ctx, player, level.bounds);
      }

      const hitIds = new Set(level.hitElementIds ?? []);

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
          hitIds.has(splitter.id)
        );
      }
      for (const filter of level.filters ?? []) {
        this.optics.drawFilter(ctx, filter);
      }

      // 6. Volumetric golden sunbeams & contact flares
      this.optics.drawBeams(ctx, beams, time);

      // 7. Interaction tether, sunbeam emitters & rotatable gimballed brass mirrors
      if (player) {
        this.playerRenderer.drawInteractionTether(
          ctx,
          player,
          [...level.mirrors, ...(level.splitters ?? [])],
          time
        );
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
          hitIds.has(mirror.id)
        );
      }

      // 8. Playable glowing brass automaton
      if (player) {
        this.playerRenderer.drawPlayer(ctx, player, time);
      }
    }

    // 9. Foreground dust, bokeh, patina grain & warm vignette
    const dustIntensity = level?.receivers?.some((r) => r.lit) ? 1.25 : 1;
    this.atmosphere.drawForeground(ctx, time, this.textures, dustIntensity);
  }
}
