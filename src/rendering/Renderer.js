import { AtmosphericLayer } from './AtmosphericLayer.js';
import { MechanicalRenderer } from './MechanicalRenderer.js';
import { OpticsRenderer } from './OpticsRenderer.js';
import { ProceduralTextures } from './ProceduralTextures.js';

/**
 * Layered HTML5 Canvas compositor for Horology Catoptric.
 *
 * Render order:
 *  1. Cached guilloché watch-case backdrop & corner brass filigree
 *  2. Distant skeleton gears, breathing mainspring, oscillating balance wheel, sunshafts
 *  3. Interactive interlocking brass gear train
 *  4. Structural riveted bulkheads / walls
 *  5. Solar receiver sub-dials & optional splitters / optical filters
 *  6. Volumetric multi-pass golden sunbeams & starburst contact flares
 *  7. Sun-lantern emitters & gimballed brass catoptric mirrors
 *  8. Foreground golden dust motes, bokeh orbs, sepia patina grain & optical vignette
 */
export class Renderer {
  constructor() {
    this.textures = new ProceduralTextures();
    this.atmosphere = new AtmosphericLayer();
    this.mechanics = new MechanicalRenderer();
    this.optics = new OpticsRenderer();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} frameState
   */
  render(ctx, frameState) {
    const { level, beams, time, hoveredMirrorId, selectedMirrorId } = frameState;

    // 1 & 2. Atmospheric antique mechanical world
    this.atmosphere.drawBackground(ctx, time, this.textures);

    if (level) {
      // 3. Interlocking brass gears beneath the optical plane
      const anyPowered = level.receivers.some((r) => r.charge > 0.12);
      for (const gear of level.gears) {
        const active = anyPowered && Math.abs(gear.angularVelocity) > 0.01;
        this.mechanics.drawGear(ctx, gear, active, time);
      }

      // 4. Structural brass walls / escapement bulkheads
      for (const wall of level.walls) {
        this.mechanics.drawWall(ctx, wall);
      }

      // 5. Solar receiver sub-dials & auxiliary optical elements
      for (const receiver of level.receivers) {
        this.optics.drawReceiver(ctx, receiver, time);
      }
      for (const splitter of level.splitters ?? []) {
        this.optics.drawSplitter(ctx, splitter);
      }
      for (const filter of level.filters ?? []) {
        this.optics.drawFilter(ctx, filter);
      }

      // 6. Volumetric golden sunbeams & contact flares
      this.optics.drawBeams(ctx, beams, time);

      // 7. Sunbeam emitters & rotatable gimballed brass mirrors
      for (const emitter of level.emitters) {
        this.optics.drawEmitter(ctx, emitter, time);
      }
      for (const mirror of level.mirrors) {
        this.optics.drawMirror(
          ctx,
          mirror,
          mirror.id === hoveredMirrorId,
          mirror.id === selectedMirrorId
        );
      }
    }

    // 8. Foreground dust, bokeh, patina grain & warm vignette
    const dustIntensity = level?.receivers?.some((r) => r.lit) ? 1.25 : 1;
    this.atmosphere.drawForeground(ctx, time, this.textures, dustIntensity);
  }
}
