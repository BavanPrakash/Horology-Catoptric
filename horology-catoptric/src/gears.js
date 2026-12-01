import { THEME } from './config.js';

/**
 * Computes the deterministic rotation angle of a gear at a given timestamp.
 *
 * @param {{ speed: number, phase?: number }} gear
 * @param {number} timeSeconds
 * @returns {number}
 */
export function computeGearAngle(gear, timeSeconds) {
  return (gear.phase ?? 0) + gear.speed * timeSeconds;
}

/**
 * Builds the decorative gear train positioned inside the pocketwatch chamber.
 *
 * @param {number} cx Center X of the pocketwatch dial
 * @param {number} cy Center Y of the pocketwatch dial
 * @param {number} dialRadius Inner dial radius
 * @returns {Array<object>}
 */
export function createDecorativeGears(cx, cy, dialRadius) {
  const specs = [
    {
      dx: -0.44,
      dy: 0.24,
      rRatio: 0.26,
      teeth: 20,
      spokes: 5,
      speed: 0.22,
      phase: 0.1,
      fill: THEME.agedBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      dx: -0.15,
      dy: 0.44,
      rRatio: 0.16,
      teeth: 12,
      spokes: 4,
      speed: -0.366,
      phase: 0.26,
      fill: THEME.copperAccent,
      rim: THEME.brightBrass,
      jewel: false,
    },
    {
      dx: 0.46,
      dy: -0.22,
      rRatio: 0.24,
      teeth: 18,
      spokes: 6,
      speed: -0.18,
      phase: 0.4,
      fill: THEME.darkBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
    {
      dx: 0.22,
      dy: -0.44,
      rRatio: 0.15,
      teeth: 12,
      spokes: 4,
      speed: 0.27,
      phase: 0.05,
      fill: THEME.agedBronze,
      rim: THEME.brightBrass,
      jewel: false,
    },
    {
      dx: -0.42,
      dy: -0.34,
      rRatio: 0.18,
      teeth: 14,
      spokes: 5,
      speed: 0.16,
      phase: 0.5,
      fill: THEME.darkBronze,
      rim: THEME.copperAccent,
      jewel: false,
    },
    {
      dx: 0.41,
      dy: 0.34,
      rRatio: 0.19,
      teeth: 16,
      spokes: 5,
      speed: -0.2,
      phase: 0.15,
      fill: THEME.agedBronze,
      rim: THEME.antiqueBrass,
      jewel: true,
    },
  ];

  return specs.map((spec) => ({
    x: cx + spec.dx * dialRadius,
    y: cy + spec.dy * dialRadius,
    radius: dialRadius * spec.rRatio,
    teeth: spec.teeth,
    spokes: spec.spokes,
    speed: spec.speed,
    phase: spec.phase,
    fill: spec.fill,
    rim: spec.rim,
    jewel: spec.jewel,
  }));
}

/**
 * Traces and paints a single mechanical spoked gear.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof createDecorativeGears>[number]} gear
 * @param {number} angle
 */
export function drawGear(ctx, gear, angle) {
  const { x, y, radius, teeth, spokes, fill, rim, jewel } = gear;
  const outerRadius = radius;
  const rootRadius = radius * 0.84;
  const innerRimRadius = radius * 0.66;
  const hubRadius = radius * 0.24;
  const step = (Math.PI * 2) / teeth;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Gear teeth + outer rim silhouette
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const base = i * step;
    const a0 = base;
    const a1 = base + step * 0.18;
    const a2 = base + step * 0.36;
    const a3 = base + step * 0.64;
    const a4 = base + step * 0.82;

    if (i === 0) {
      ctx.moveTo(Math.cos(a0) * rootRadius, Math.sin(a0) * rootRadius);
    } else {
      ctx.lineTo(Math.cos(a0) * rootRadius, Math.sin(a0) * rootRadius);
    }
    ctx.lineTo(Math.cos(a1) * outerRadius, Math.sin(a1) * outerRadius);
    ctx.lineTo(Math.cos(a2) * outerRadius, Math.sin(a2) * outerRadius);
    ctx.lineTo(Math.cos(a3) * rootRadius, Math.sin(a3) * rootRadius);
    ctx.lineTo(Math.cos(a4) * rootRadius, Math.sin(a4) * rootRadius);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rim;
  ctx.stroke();

  // Recessed cutout cavity inside the gear ring
  ctx.beginPath();
  ctx.arc(0, 0, innerRimRadius, 0, Math.PI * 2);
  ctx.fillStyle = THEME.cavityDeep;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rim;
  ctx.stroke();

  // Spokes connecting hub to inner rim
  ctx.strokeStyle = fill;
  ctx.lineWidth = Math.max(3, radius * 0.12);
  for (let s = 0; s < spokes; s += 1) {
    const spokeAngle = (s * Math.PI * 2) / spokes;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(
      Math.cos(spokeAngle) * innerRimRadius,
      Math.sin(spokeAngle) * innerRimRadius
    );
    ctx.stroke();
  }

  // Center hub & ruby/brass bearing pin
  ctx.beginPath();
  ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = THEME.darkBronze;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, hubRadius * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = jewel ? THEME.rubyJewel : THEME.cavityDeep;
  ctx.fill();

  ctx.restore();
}
