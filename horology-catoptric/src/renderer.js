import { THEME } from './config.js';
import { computeGearAngle, createDecorativeGears, drawGear } from './gears.js';
import { renderSecretEnvironment } from './secret-renderer.js';
import { getGravityState } from './gravity.js';
import { createSunSource, traceSunbeam } from './light.js';
import { getEscapementOccluderSegments } from './mechanisms/escapement.js';
import { applyReceiverIllumination, createReceiver } from './receivers.js';
import { createReflector } from './reflectors.js';

const ROMAN_CARDINALS = [
  { label: 'XII', angle: -Math.PI / 2 },
  { label: 'III', angle: 0 },
  { label: 'VI', angle: Math.PI / 2 },
  { label: 'IX', angle: Math.PI },
];

/**
 * Builds deterministic scene geometry for the pocketwatch environment.
 *
 * @param {number} width
 * @param {number} height
 * @returns {object}
 */
export function createScene(width, height) {
  const cx = width / 2;
  const cy = height * 0.54;
  const outerRadius = Math.min(width, height) * 0.41;
  const innerRadius = outerRadius * 0.85;
  const watchZoom = 1.13;
  const viewCx = width / 2;
  const viewCy = height * 0.525;
  const sunX = cx - innerRadius * 0.52;
  const sunY = cy - innerRadius * 0.48;

  const motes = Array.from({ length: 14 }, (_, idx) => ({
    baseOffsetX: ((idx * 37) % 100) / 100,
    baseOffsetY: ((idx * 61) % 100) / 100,
    radius: 1.1 + (idx % 3) * 0.65,
    speed: 0.25 + (idx % 5) * 0.08,
    phase: idx * 0.9,
  }));

  const opticalDemo = {
    sunSource: createSunSource({
      x: sunX,
      y: sunY,
      direction: { x: 1, y: 0 },
      maxLength: innerRadius * 4.5,
      maxReflections: 8,
      intensity: 0.95,
    }),
    reflectors: [
      createReflector({
        id: 'chamber-mirror-ne',
        x: cx + innerRadius * 0.42,
        y: sunY,
        angle: Math.PI / 4,
        length: innerRadius * 0.28,
        thickness: 9,
        reflectivity: 0.94,
      }),
      createReflector({
        id: 'chamber-mirror-se',
        x: cx + innerRadius * 0.42,
        y: cy + innerRadius * 0.42,
        angle: -Math.PI / 4,
        length: innerRadius * 0.28,
        thickness: 9,
        reflectivity: 0.94,
      }),
    ],
    receivers: [
      createReceiver({
        id: 'chamber-receiver-sw',
        x: cx - innerRadius * 0.36,
        y: cy + innerRadius * 0.42,
        radius: Math.max(14, innerRadius * 0.095),
      }),
    ],
  };

  return {
    width,
    height,
    cx,
    cy,
    outerRadius,
    innerRadius,
    watchZoom,
    viewCx,
    viewCy,
    sunX,
    sunY,
    gears: createDecorativeGears(cx, cy, innerRadius),
    motes,
    opticalDemo,
  };
}

/**
 * Converts logical canvas pixel coordinates (e.g. pointer clicks inside 960x600)
 * into unscaled world coordinates used by reflectors, escapements, and optics.
 */
export function canvasToWorldCoords(scene, canvasX, canvasY) {
  const zoom = scene?.watchZoom ?? 1;
  if (!scene || !Number.isFinite(zoom) || zoom === 1) {
    return { x: canvasX, y: canvasY };
  }
  const viewCx = scene.viewCx ?? scene.cx;
  const viewCy = scene.viewCy ?? scene.cy;
  return {
    x: scene.cx + (canvasX - viewCx) / zoom,
    y: scene.cy + (canvasY - viewCy) / zoom,
  };
}

function applyWatchTransform(ctx, scene) {
  const zoom = scene?.watchZoom ?? 1;
  if (
    !scene ||
    !Number.isFinite(zoom) ||
    zoom === 1 ||
    typeof ctx.translate !== 'function' ||
    typeof ctx.scale !== 'function'
  ) {
    return false;
  }
  const viewCx = scene.viewCx ?? scene.cx;
  const viewCy = scene.viewCy ?? scene.cy;
  ctx.save();
  ctx.translate(viewCx, viewCy);
  ctx.scale(zoom, zoom);
  ctx.translate(-scene.cx, -scene.cy);
  return true;
}

function drawWorkshopBackdrop(ctx, width, height) {
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    40,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  bgGrad.addColorStop(0, '#222026');
  bgGrad.addColorStop(0.55, THEME.charcoalBg);
  bgGrad.addColorStop(1, '#09090b');

  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle horological drafting crosshairs behind the watch
  ctx.save();
  ctx.strokeStyle = 'rgba(200, 155, 60, 0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(0, height * 0.54);
  ctx.lineTo(width, height * 0.54);
  ctx.moveTo(width * 0.5, 0);
  ctx.lineTo(width * 0.5, height);
  ctx.stroke();
  ctx.setLineDash([]);

  // Brass corner brackets and rivets
  const inset = 18;
  const arm = 26;
  const corners = [
    [inset, inset, 1, 1],
    [width - inset, inset, -1, 1],
    [inset, height - inset, 1, -1],
    [width - inset, height - inset, -1, -1],
  ];

  ctx.strokeStyle = THEME.agedBronze;
  ctx.lineWidth = 2;
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + sx * arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * arm);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + sx * 8, y + sy * 8, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = THEME.antiqueBrass;
    ctx.fill();
  }
  ctx.restore();
}

function drawPocketwatchCrown(ctx, cx, topY, outerRadius) {
  const neckW = outerRadius * 0.13;
  const neckH = outerRadius * 0.042;
  const crownW = outerRadius * 0.19;
  const crownH = outerRadius * 0.032;
  const bowRadius = outerRadius * 0.045;

  ctx.save();

  // Hanging bow ring
  ctx.beginPath();
  ctx.arc(cx, topY - neckH - crownH * 0.5, bowRadius, Math.PI * 0.15, Math.PI * 0.85, true);
  ctx.lineWidth = Math.max(3.5, outerRadius * 0.022);
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  // Pendant stem
  const stemGrad = ctx.createLinearGradient(cx - neckW / 2, 0, cx + neckW / 2, 0);
  stemGrad.addColorStop(0, THEME.darkBronze);
  stemGrad.addColorStop(0.5, THEME.brightBrass);
  stemGrad.addColorStop(1, THEME.agedBronze);
  ctx.fillStyle = stemGrad;
  ctx.fillRect(cx - neckW / 2, topY - neckH, neckW, neckH + 4);

  // Knurled winding crown
  ctx.fillStyle = stemGrad;
  ctx.fillRect(cx - crownW / 2, topY - neckH - crownH, crownW, crownH);
  ctx.strokeStyle = THEME.darkBronze;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - crownW / 2, topY - neckH - crownH, crownW, crownH);

  ctx.restore();
}

function drawPocketwatchCasing(ctx, scene) {
  const { cx, cy, outerRadius, innerRadius } = scene;
  drawPocketwatchCrown(ctx, cx, cy - outerRadius, outerRadius);

  ctx.save();

  // Drop shadow behind pocketwatch
  ctx.beginPath();
  ctx.arc(cx, cy + 4, outerRadius + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fill();

  // Outer brass bezel
  const bezelGrad = ctx.createLinearGradient(
    cx - outerRadius,
    cy - outerRadius,
    cx + outerRadius,
    cy + outerRadius
  );
  bezelGrad.addColorStop(0, THEME.brightBrass);
  bezelGrad.addColorStop(0.35, THEME.antiqueBrass);
  bezelGrad.addColorStop(0.75, THEME.agedBronze);
  bezelGrad.addColorStop(1, THEME.darkBronze);

  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = THEME.darkBronze;
  ctx.stroke();

  // Inner chapter ring step
  const chapterRadius = outerRadius * 0.93;
  ctx.beginPath();
  ctx.arc(cx, cy, chapterRadius, 0, Math.PI * 2);
  ctx.fillStyle = THEME.interiorPanel;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  // Minute and hour chapter tick marks
  for (let i = 0; i < 60; i += 1) {
    const angle = (i * Math.PI * 2) / 60 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const rStart = chapterRadius - (isMajor ? 11 : 6);
    const rEnd = chapterRadius - 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rStart, cy + Math.sin(angle) * rStart);
    ctx.lineTo(cx + Math.cos(angle) * rEnd, cy + Math.sin(angle) * rEnd);
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.strokeStyle = isMajor ? THEME.brightBrass : THEME.agedBronze;
    ctx.stroke();
  }

  // Roman numeral cardinal markers
  ctx.fillStyle = THEME.ivoryText;
  ctx.font = `600 ${Math.round(outerRadius * 0.068)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const numeralR = (chapterRadius + innerRadius) * 0.49;
  for (const item of ROMAN_CARDINALS) {
    ctx.fillText(
      item.label,
      cx + Math.cos(item.angle) * numeralR,
      cy + Math.sin(item.angle) * numeralR
    );
  }

  // Inner chamber cavity
  const cavityGrad = ctx.createRadialGradient(cx, cy - 20, 20, cx, cy, innerRadius);
  cavityGrad.addColorStop(0, '#1e1c22');
  cavityGrad.addColorStop(0.75, THEME.cavityDeep);
  cavityGrad.addColorStop(1, '#080709');

  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = cavityGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  ctx.restore();
}

function drawScrew(ctx, x, y, radius = 3.5) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = THEME.brightBrass;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = THEME.darkBronze;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - radius * 0.65, y - radius * 0.25);
  ctx.lineTo(x + radius * 0.65, y + radius * 0.25);
  ctx.stroke();
}

function drawDecorativeSpiralCoil(ctx, x, y, maxRadius, turns, timeSeconds) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(timeSeconds * 1.4) * 0.08);
  ctx.beginPath();
  const steps = turns * 28;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const r = 3 + t * (maxRadius - 3);
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = THEME.copperAccent;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawDecorativeOpticalRing(ctx, cx, cy, innerRadius, timeSeconds) {
  ctx.save();

  // Concentric brass calibration ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius * 0.68, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(200, 155, 60, 0.28)';
  ctx.stroke();

  // Inner optical sighting reticle ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius * 0.34, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(230, 194, 110, 0.35)';
  ctx.stroke();

  // Slowly drifting outer calibration vernier arc (purely decorative)
  const sweepStart = timeSeconds * 0.12;
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius * 0.72, sweepStart, sweepStart + Math.PI * 0.35);
  ctx.lineWidth = 3;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  ctx.restore();
}

function drawMechanicalComponents(ctx, scene, timeSeconds) {
  const { cx, cy, innerRadius } = scene;

  ctx.save();

  // Lower-right decorative balance wheel & spiral hairspring
  const wheelX = cx + innerRadius * 0.18;
  const wheelY = cy + innerRadius * 0.46;
  const wheelR = innerRadius * 0.17;
  const osc = Math.sin(timeSeconds * 2.1) * 0.22;

  ctx.save();
  ctx.translate(wheelX, wheelY);
  ctx.rotate(osc);
  ctx.beginPath();
  ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * wheelR, Math.sin(a) * wheelR);
    ctx.lineWidth = 2;
    ctx.strokeStyle = THEME.antiqueBrass;
    ctx.stroke();
  }
  ctx.restore();

  drawDecorativeSpiralCoil(ctx, wheelX, wheelY, wheelR * 0.62, 4, timeSeconds);

  // Brass horological bridge plate spanning the balance wheel hub
  ctx.beginPath();
  ctx.moveTo(wheelX - wheelR * 1.1, wheelY + wheelR * 0.2);
  ctx.quadraticCurveTo(wheelX, wheelY - wheelR * 0.35, wheelX + wheelR * 1.05, wheelY - wheelR * 0.05);
  ctx.lineWidth = 8;
  ctx.strokeStyle = THEME.agedBronze;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  drawScrew(ctx, wheelX - wheelR * 0.95, wheelY + wheelR * 0.16, 3.2);
  drawScrew(ctx, wheelX + wheelR * 0.9, wheelY - wheelR * 0.06, 3.2);

  // Ruby jewel bearing at balance wheel center
  ctx.beginPath();
  ctx.arc(wheelX, wheelY, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = THEME.rubyJewel;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  // Upper decorative brass anchor bridge
  ctx.beginPath();
  ctx.moveTo(cx - innerRadius * 0.24, cy - innerRadius * 0.62);
  ctx.quadraticCurveTo(cx, cy - innerRadius * 0.74, cx + innerRadius * 0.28, cy - innerRadius * 0.58);
  ctx.lineWidth = 10;
  ctx.strokeStyle = THEME.darkBronze;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.stroke();

  drawScrew(ctx, cx - innerRadius * 0.2, cy - innerRadius * 0.63, 3.2);
  drawScrew(ctx, cx + innerRadius * 0.24, cy - innerRadius * 0.59, 3.2);

  drawDecorativeOpticalRing(ctx, cx, cy, innerRadius, timeSeconds);

  ctx.restore();
}

function drawSunlightSource(ctx, scene, timeSeconds, sunSource = null) {
  const sunX = sunSource?.x ?? scene.sunX;
  const sunY = sunSource?.y ?? scene.sunY;
  const { cx, cy, innerRadius, motes } = scene;
  const pulse = 0.92 + 0.08 * Math.sin(timeSeconds * 1.6);

  ctx.save();

  // Soft golden ambient glow cone into the watch chamber
  const glowRadius = innerRadius * 0.92 * pulse;
  const ambientGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, glowRadius);
  ambientGrad.addColorStop(0, 'rgba(255, 244, 194, 0.55)');
  ambientGrad.addColorStop(0.18, 'rgba(255, 217, 112, 0.24)');
  ambientGrad.addColorStop(0.55, 'rgba(255, 217, 112, 0.07)');
  ambientGrad.addColorStop(1, 'rgba(255, 217, 112, 0)');

  ctx.beginPath();
  ctx.arc(sunX, sunY, glowRadius, 0, Math.PI * 2);
  ctx.fillStyle = ambientGrad;
  ctx.fill();

  // Subtle volumetric light wash directed toward center dial (visual ambiance only)
  const washGrad = ctx.createLinearGradient(sunX, sunY, cx + 60, cy + 60);
  washGrad.addColorStop(0, 'rgba(255, 217, 112, 0.16)');
  washGrad.addColorStop(1, 'rgba(255, 217, 112, 0)');
  ctx.beginPath();
  ctx.moveTo(sunX - 10, sunY + 12);
  ctx.lineTo(sunX + 14, sunY - 10);
  ctx.lineTo(cx + innerRadius * 0.55, cy + innerRadius * 0.22);
  ctx.lineTo(cx + innerRadius * 0.18, cy + innerRadius * 0.55);
  ctx.closePath();
  ctx.fillStyle = washGrad;
  ctx.fill();

  // Brass solar oculus frame
  ctx.beginPath();
  ctx.arc(sunX, sunY, 17, 0, Math.PI * 2);
  ctx.fillStyle = THEME.agedBronze;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  // Glowing golden sunlight aperture core
  const coreGrad = ctx.createRadialGradient(sunX, sunY, 1, sunX, sunY, 13 * pulse);
  coreGrad.addColorStop(0, THEME.sunlightCore);
  coreGrad.addColorStop(0.55, THEME.goldenSunlight);
  coreGrad.addColorStop(1, 'rgba(200, 155, 60, 0.2)');
  ctx.beginPath();
  ctx.arc(sunX, sunY, 13, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Drifting golden dust motes in the sunlight
  for (const mote of motes) {
    const mx = sunX + (mote.baseOffsetX - 0.15) * innerRadius * 0.95 + Math.sin(timeSeconds * mote.speed + mote.phase) * 8;
    const my = sunY + (mote.baseOffsetY - 0.1) * innerRadius * 0.85 + Math.cos(timeSeconds * mote.speed + mote.phase) * 6;
    const alpha = 0.25 + 0.25 * Math.sin(timeSeconds * 1.3 + mote.phase);
    ctx.beginPath();
    ctx.arc(mx, my, mote.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 232, 158, ${alpha.toFixed(3)})`;
    ctx.fill();
  }

  ctx.restore();
}

function drawCanvasCornerLabels(ctx, scene, levelConfig = null) {
  if (!levelConfig) {
    return;
  }
  const { width } = scene;
  ctx.save();
  ctx.textBaseline = 'middle';

  ctx.textAlign = 'left';
  ctx.fillStyle = THEME.goldenSunlight;
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText(
    `LEVEL ${levelConfig.id}: ${levelConfig.name.toUpperCase()}`,
    36,
    30
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = THEME.mutedIvory;
  ctx.font = '600 12px Georgia, serif';
  ctx.fillText(
    `DIFFICULTY: ${levelConfig.difficulty.toUpperCase()}`,
    width - 36,
    30
  );
  ctx.restore();
}

function drawDialInscription(ctx, scene, state, levelConfig = null) {
  const { cx, cy, innerRadius } = scene;

  ctx.save();
  ctx.textBaseline = 'middle';

  if (levelConfig) {
    // Subtle engraved brand mark at bottom of dial
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(200, 155, 60, 0.52)';
    ctx.font = '600 11px Georgia, serif';
    ctx.fillText('HOROLOGY CATOPTRIC', cx, cy + innerRadius * 0.84);
  } else {
    ctx.textAlign = 'center';

    // Engraved nameplate backing inside the watch dial
    const plateW = innerRadius * 0.98;
    const plateH = 38;
    const plateX = cx - plateW / 2;
    const plateY = cy - plateH / 2 - innerRadius * 0.04;

    ctx.fillStyle = 'rgba(13, 12, 15, 0.72)';
    ctx.fillRect(plateX, plateY, plateW, plateH);
    ctx.strokeStyle = 'rgba(200, 155, 60, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(plateX, plateY, plateW, plateH);

    ctx.fillStyle = THEME.goldenSunlight;
    ctx.font = `600 ${Math.round(innerRadius * 0.095)}px Georgia, serif`;
    ctx.fillText('HOROLOGY CATOPTRIC', cx, plateY + 14);

    ctx.fillStyle = THEME.mutedIvory;
    ctx.font = `${Math.round(innerRadius * 0.055)}px Georgia, serif`;
    ctx.fillText(
      `LEVEL ${state.currentLevel}  •  CHAMBER STANDBY`,
      cx,
      plateY + 29
    );
  }

  ctx.restore();
}

function drawInputFeedback(ctx, inputFeedback) {
  const mouse = inputFeedback?.mouse;
  if (!mouse) {
    return;
  }

  ctx.save();

  if (mouse.lastClick && typeof inputFeedback.nowMs === 'number') {
    const ageMs = inputFeedback.nowMs - mouse.lastClick.timestamp;
    if (ageMs >= 0 && ageMs < 450) {
      const progress = ageMs / 450;
      const rippleRadius = 8 + progress * 22;
      const alpha = (1 - progress) * 0.75;
      ctx.beginPath();
      ctx.arc(mouse.lastClick.x, mouse.lastClick.y, rippleRadius, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(255, 217, 112, ${alpha.toFixed(3)})`;
      ctx.stroke();
    }
  }

  if (mouse.inside) {
    const r = 11;
    ctx.strokeStyle = 'rgba(255, 217, 112, 0.68)';
    ctx.lineWidth = 1.25;

    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mouse.x - r - 4, mouse.y);
    ctx.lineTo(mouse.x - r + 3, mouse.y);
    ctx.moveTo(mouse.x + r - 3, mouse.y);
    ctx.lineTo(mouse.x + r + 4, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - r - 4);
    ctx.lineTo(mouse.x, mouse.y - r + 3);
    ctx.moveTo(mouse.x, mouse.y + r - 3);
    ctx.lineTo(mouse.x, mouse.y + r + 4);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSunbeamTrace(ctx, trace, timeSeconds) {
  if (!trace || !Array.isArray(trace.segments) || trace.segments.length === 0) {
    return;
  }

  const shimmer = 0.92 + 0.08 * Math.sin(timeSeconds * 4);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const segment of trace.segments) {
    const strength = Math.max(0.15, (segment.intensity ?? 1) * shimmer);

    // Outer golden bloom
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 10;
    ctx.strokeStyle = `rgba(255, 217, 112, ${(0.2 * strength).toFixed(3)})`;
    ctx.stroke();

    // Mid sunlight beam
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = `rgba(255, 224, 130, ${(0.62 * strength).toFixed(3)})`;
    ctx.stroke();

    // Crisp hot core
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = `rgba(255, 248, 216, ${(0.95 * strength).toFixed(3)})`;
    ctx.stroke();
  }

  // Reflection points
  for (const point of trace.reflectionPoints) {
    const glow = ctx.createRadialGradient(point.x, point.y, 1, point.x, point.y, 14);
    glow.addColorStop(0, 'rgba(255, 248, 216, 0.95)');
    glow.addColorStop(0.4, 'rgba(255, 217, 112, 0.55)');
    glow.addColorStop(1, 'rgba(255, 217, 112, 0)');

    ctx.beginPath();
    ctx.arc(point.x, point.y, 14, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = THEME.sunlightCore;
    ctx.fill();
  }

  // Opaque occluder / escapement impact sparks
  for (const segment of trace.segments) {
    if (segment.hitType !== 'occluder') {
      continue;
    }
    ctx.beginPath();
    ctx.arc(segment.end.x, segment.end.y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 120, 72, 0.35)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(segment.end.x, segment.end.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = THEME.sunlightCore;
    ctx.fill();
  }

  ctx.restore();
}

function drawStaticObstacles(ctx, obstacles) {
  if (!Array.isArray(obstacles) || obstacles.length === 0) {
    return;
  }

  ctx.save();
  for (const obstacle of obstacles) {
    const isBrass = obstacle.material === 'antique-brass';
    ctx.fillStyle = isBrass ? THEME.agedBronze : THEME.darkBronze;
    ctx.fillRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);

    ctx.lineWidth = 2;
    ctx.strokeStyle = isBrass ? THEME.brightBrass : THEME.antiqueBrass;
    ctx.strokeRect(obstacle.x, obstacle.y, obstacle.width, obstacle.height);

    // Top bevel highlight
    ctx.beginPath();
    ctx.moveTo(obstacle.x + 2, obstacle.y + 2);
    ctx.lineTo(obstacle.x + obstacle.width - 2, obstacle.y + 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 244, 194, 0.35)';
    ctx.stroke();

    // Corner brass rivets
    const rivetOffset = 6;
    if (obstacle.width >= 28 && obstacle.height >= 12) {
      drawScrew(ctx, obstacle.x + rivetOffset, obstacle.y + obstacle.height / 2, 2.6);
      drawScrew(
        ctx,
        obstacle.x + obstacle.width - rivetOffset,
        obstacle.y + obstacle.height / 2,
        2.6
      );
    }
  }
  ctx.restore();
}

function drawLevelDecorations(ctx, decorativeObjects, timeSeconds) {
  if (!Array.isArray(decorativeObjects) || decorativeObjects.length === 0) {
    return;
  }

  for (const item of decorativeObjects) {
    if (item.kind === 'gear') {
      drawGear(ctx, item, computeGearAngle(item, timeSeconds));
    } else if (item.kind === 'jewel-stud') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius, 0, Math.PI * 2);
      ctx.fillStyle = THEME.agedBronze;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = THEME.brightBrass;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = THEME.rubyJewel;
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawReflector(ctx, reflector, isSelected = false) {
  if (!reflector || !reflector.active) {
    return;
  }

  const half = reflector.length / 2;
  const thickness = reflector.thickness ?? 8;

  ctx.save();
  ctx.translate(reflector.x, reflector.y);

  if (isSelected) {
    ctx.beginPath();
    ctx.arc(0, 0, half + 10, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 217, 112, 0.85)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, half + 15, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 244, 194, 0.45)';
    ctx.stroke();
  }

  ctx.rotate(reflector.angle);

  // Bronze backing cradle
  ctx.fillStyle = reflector.accentColor ? THEME.darkBronze : THEME.agedBronze;
  ctx.fillRect(-half, -thickness / 2, reflector.length, thickness);
  ctx.lineWidth = isSelected ? 2.2 : 1.6;
  ctx.strokeStyle = isSelected ? THEME.goldenSunlight : reflector.accentColor ?? THEME.darkBronze;
  ctx.strokeRect(-half, -thickness / 2, reflector.length, thickness);

  // Polished reflective silver-gold mirror face
  ctx.beginPath();
  ctx.moveTo(-half + 2, 0);
  ctx.lineTo(half - 2, 0);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = THEME.sunlightCore;
  ctx.stroke();

  // Brass end caps / pivot studs
  drawScrew(ctx, -half + 3, 0, 3.2);
  drawScrew(ctx, half - 3, 0, 3.2);

  ctx.restore();

  if (reflector.label) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSelected ? THEME.goldenSunlight : reflector.accentColor ?? THEME.ivoryText;
    ctx.font = '600 10px Georgia, serif';
    ctx.fillText(reflector.label, reflector.x, reflector.y - 24);
    ctx.restore();
  }
}

function drawReceiver(ctx, receiver, timeSeconds) {
  if (!receiver || !receiver.active) {
    return;
  }

  const { x, y, radius, illuminated } = receiver;
  const pulse = illuminated ? 0.92 + 0.08 * Math.sin(timeSeconds * 3.5) : 1;

  ctx.save();

  if (illuminated) {
    const haloRadius = radius * 1.9 * pulse;
    const halo = ctx.createRadialGradient(x, y, radius * 0.3, x, y, haloRadius);
    halo.addColorStop(0, 'rgba(255, 244, 194, 0.72)');
    halo.addColorStop(0.45, 'rgba(255, 217, 112, 0.32)');
    halo.addColorStop(1, 'rgba(255, 217, 112, 0)');
    ctx.beginPath();
    ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
  }

  // Outer brass receiver housing
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = illuminated ? THEME.agedBronze : THEME.darkBronze;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = illuminated ? THEME.goldenSunlight : THEME.antiqueBrass;
  ctx.stroke();

  // Inner optical collector core
  const innerR = radius * 0.64;
  ctx.beginPath();
  ctx.arc(x, y, innerR, 0, Math.PI * 2);
  if (illuminated) {
    const coreGrad = ctx.createRadialGradient(x, y, 1, x, y, innerR);
    coreGrad.addColorStop(0, THEME.sunlightCore);
    coreGrad.addColorStop(0.65, THEME.goldenSunlight);
    coreGrad.addColorStop(1, THEME.antiqueBrass);
    ctx.fillStyle = coreGrad;
  } else {
    ctx.fillStyle = '#201a14';
  }
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  if (receiver.label) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = illuminated ? THEME.goldenSunlight : THEME.mutedIvory;
    ctx.font = '600 9px Georgia, serif';
    ctx.fillText(receiver.label, x, y + radius + 11);
  }

  ctx.restore();
}

function drawGravityIndicator(ctx, scene, state, gravityFeedback) {
  const gravity = gravityFeedback ?? getGravityState(state);
  const { cx, cy, innerRadius } = scene;
  const dialX = cx - innerRadius * 0.56;
  const dialY = cy + innerRadius * 0.04;
  const dialR = Math.max(24, innerRadius * 0.14);

  let rotationFlash = 0;
  if (
    gravityFeedback?.lastRotationAtMs !== null &&
    gravityFeedback?.lastRotationAtMs !== undefined &&
    typeof gravityFeedback.nowMs === 'number'
  ) {
    const ageMs = gravityFeedback.nowMs - gravityFeedback.lastRotationAtMs;
    if (ageMs >= 0 && ageMs < 650) {
      rotationFlash = 1 - ageMs / 650;
    }
  }

  ctx.save();

  // Subtle pocketwatch chamber pulse when gravity rotates
  if (rotationFlash > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius - 3, 0, Math.PI * 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = `rgba(255, 217, 112, ${(rotationFlash * 0.55).toFixed(3)})`;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialX, dialY, dialR + (1 - rotationFlash) * 18, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgba(255, 217, 112, ${(rotationFlash * 0.85).toFixed(3)})`;
    ctx.stroke();
  }

  // Sub-dial brass housing
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
  ctx.fillStyle = THEME.cavityDeep;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = rotationFlash > 0 ? THEME.goldenSunlight : THEME.antiqueBrass;
  ctx.stroke();

  // Cardinal tick pips (DOWN, LEFT, UP, RIGHT)
  const cardinals = [
    { x: 0, y: 1, active: gravity.direction === 0 },
    { x: -1, y: 0, active: gravity.direction === 1 },
    { x: 0, y: -1, active: gravity.direction === 2 },
    { x: 1, y: 0, active: gravity.direction === 3 },
  ];
  for (const dir of cardinals) {
    ctx.beginPath();
    ctx.arc(
      dialX + dir.x * (dialR - 5),
      dialY + dir.y * (dialR - 5),
      dir.active ? 2.6 : 1.5,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = dir.active ? THEME.goldenSunlight : THEME.agedBronze;
    ctx.fill();
  }

  // Gravity direction compass needle
  const vx = gravity.vector.x;
  const vy = gravity.vector.y;
  const tipX = dialX + vx * (dialR * 0.68);
  const tipY = dialY + vy * (dialR * 0.68);
  const tailX = dialX - vx * (dialR * 0.32);
  const tailY = dialY - vy * (dialR * 0.32);
  const perpX = -vy * 4.5;
  const perpY = vx * 4.5;

  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(dialX + perpX, dialY + perpY);
  ctx.lineTo(tailX, tailY);
  ctx.lineTo(dialX - perpX, dialY - perpY);
  ctx.closePath();
  ctx.fillStyle = THEME.goldenSunlight;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = THEME.darkBronze;
  ctx.stroke();

  // Center jewel pivot
  ctx.beginPath();
  ctx.arc(dialX, dialY, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = THEME.rubyJewel;
  ctx.fill();

  // Action pip arc (5 pips) below sub-dial
  const pipCount = gravity.threshold ?? 5;
  const pipY = dialY + dialR + 12;
  const pipSpacing = 9;
  const pipStartX = dialX - ((pipCount - 1) * pipSpacing) / 2;
  for (let i = 0; i < pipCount; i += 1) {
    const lit = i < gravity.cycleActions;
    ctx.beginPath();
    ctx.arc(pipStartX + i * pipSpacing, pipY, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = lit ? THEME.goldenSunlight : '#241d15';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = lit ? THEME.sunlightCore : THEME.agedBronze;
    ctx.stroke();
  }

  // Gravity & action counter text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldenSunlight;
  ctx.font = '600 10px Georgia, serif';
  ctx.fillText(`GRAVITY ${gravity.name}`, dialX, pipY + 13);

  ctx.fillStyle = THEME.ivoryText;
  ctx.font = '10px Georgia, serif';
  ctx.fillText(
    `${gravity.cycleActions}/${gravity.threshold}`,
    dialX,
    pipY + 25
  );

  ctx.restore();
}

function drawMainspringHazards(ctx, hazards, timeSeconds) {
  if (!Array.isArray(hazards) || hazards.length === 0) {
    return;
  }

  ctx.save();

  for (const hazard of hazards) {
    if (!hazard || !hazard.active) {
      continue;
    }

    const { x, y, radius, axis, min, max, coils = 4, direction = 1 } = hazard;

    // Guide track rail along the movement span
    const startX = axis === 'horizontal' ? min : x;
    const startY = axis === 'vertical' ? min : y;
    const endX = axis === 'horizontal' ? max : x;
    const endY = axis === 'vertical' ? max : y;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(74, 50, 25, 0.75)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = THEME.antiqueBrass;
    ctx.stroke();

    drawScrew(ctx, startX, startY, 2.8);
    drawScrew(ctx, endX, endY, 2.8);

    // Serrated bronze outer hazard teeth
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(timeSeconds * 2.2 * direction);

    const teeth = 10;
    const step = (Math.PI * 2) / teeth;
    ctx.beginPath();
    for (let i = 0; i < teeth; i += 1) {
      const a0 = i * step;
      const a1 = a0 + step * 0.5;
      const rIn = radius * 0.8;
      const rOut = radius * 1.04;
      if (i === 0) {
        ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      } else {
        ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      }
      ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
    }
    ctx.closePath();
    ctx.fillStyle = THEME.darkBronze;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = THEME.copperAccent;
    ctx.stroke();

    // Inner steel drum & tempered spiral mainspring coil
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
    ctx.fillStyle = THEME.cavityDeep;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = THEME.antiqueBrass;
    ctx.stroke();

    ctx.beginPath();
    const totalSteps = coils * 22;
    for (let s = 0; s <= totalSteps; s += 1) {
      const t = s / totalSteps;
      const angle = t * coils * Math.PI * 2;
      const r = 3 + t * (radius * 0.65 - 3);
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (s === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = THEME.brightBrass;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Ruby hazard hub
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3.5, radius * 0.2), 0, Math.PI * 2);
    ctx.fillStyle = THEME.rubyJewel;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = THEME.goldenSunlight;
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

function drawGravityBody(ctx, body, hazardCollision = null) {
  if (!body) {
    return;
  }

  const isHit = Boolean(hazardCollision?.collided);
  const r = body.radius ?? 12;

  ctx.save();
  ctx.beginPath();
  ctx.arc(body.x, body.y, r + 3, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isHit
    ? 'rgba(220, 72, 72, 0.85)'
    : 'rgba(255, 217, 112, 0.45)';
  ctx.stroke();

  const grad = ctx.createRadialGradient(
    body.x - r * 0.3,
    body.y - r * 0.3,
    1,
    body.x,
    body.y,
    r
  );
  grad.addColorStop(0, THEME.sunlightCore);
  grad.addColorStop(0.55, THEME.antiqueBrass);
  grad.addColorStop(1, THEME.darkBronze);

  ctx.beginPath();
  ctx.arc(body.x, body.y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isHit ? THEME.rubyJewel : THEME.brightBrass;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(body.x, body.y, Math.max(3, r * 0.32), 0, Math.PI * 2);
  ctx.fillStyle = isHit ? THEME.rubyJewel : THEME.cavityDeep;
  ctx.fill();

  ctx.restore();
}

function drawEscapementMechanisms(ctx, escapements, timeSeconds) {
  if (!Array.isArray(escapements) || escapements.length === 0) {
    return;
  }

  for (const esc of escapements) {
    if (!esc || !esc.active) {
      continue;
    }
    const released = esc.state === 'exit-released';
    const segments = getEscapementOccluderSegments(esc);

    // Subtle toothed escape wheel behind pallet pivot
    drawGear(
      ctx,
      {
        x: esc.x,
        y: esc.y,
        radius: 20,
        teeth: 12,
        spokes: 4,
        fill: THEME.darkBronze,
        rim: released ? THEME.brightBrass : THEME.copperAccent,
        jewel: false,
      },
      released ? timeSeconds * 0.4 : 0
    );

    ctx.save();

    // Brass pallet fork / opaque blocker arm(s)
    for (const seg of segments) {
      ctx.beginPath();
      ctx.moveTo(seg.a.x, seg.a.y);
      ctx.lineTo(seg.b.x, seg.b.y);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = THEME.darkBronze;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(seg.a.x, seg.a.y);
      ctx.lineTo(seg.b.x, seg.b.y);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = released ? THEME.brightBrass : THEME.copperAccent;
      ctx.stroke();

      // Ruby pallet stone at arm tip
      ctx.beginPath();
      ctx.arc(seg.b.x, seg.b.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = THEME.rubyJewel;
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = THEME.goldenSunlight;
      ctx.stroke();
    }

    // Pivot housing & clickable reticle
    ctx.beginPath();
    ctx.arc(esc.x, esc.y, 14, 0, Math.PI * 2);
    ctx.fillStyle = THEME.agedBronze;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = released ? THEME.goldenSunlight : THEME.copperAccent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(esc.x, esc.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = THEME.rubyJewel;
    ctx.fill();

    if (esc.label) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = released ? THEME.goldenSunlight : THEME.copperAccent;
      ctx.font = '600 9px Georgia, serif';
      ctx.fillText(
        `${esc.label} · ${released ? 'OPEN' : 'LOCKED'}`,
        esc.x,
        esc.y - 24
      );
    }

    ctx.restore();
  }
}

function drawMasterMechanism(ctx, scene, master, timeSeconds) {
  if (!master || !master.active) {
    return;
  }

  const { cx, cy, innerRadius } = scene;
  const activated = Boolean(master.activated);
  const charging = master.state === 'charging';
  const pulse = 0.88 + 0.12 * Math.sin(timeSeconds * 3.2);

  ctx.save();

  // Distinct crimson-gold royal filigree bezel ring around Level 5 chamber
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius - 7, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = activated
    ? `rgba(255, 224, 120, ${(0.8 * pulse).toFixed(3)})`
    : 'rgba(186, 56, 68, 0.52)';
  ctx.stroke();

  // Counterweight seating glyph when requiredZone is configured
  if (master.requiredZone) {
    const z = master.requiredZone;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = master.conditions?.counterweightSeated
      ? THEME.goldenSunlight
      : 'rgba(200, 155, 60, 0.45)';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Master chronometer status ring & pips near chamber top-center plaque
  const ringX = master.x;
  const ringY = master.y;
  const ringR = 28;
  ctx.beginPath();
  ctx.arc(ringX, ringY, ringR, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = activated
    ? THEME.goldenSunlight
    : charging
      ? 'rgba(255, 217, 112, 0.7)'
      : 'rgba(155, 100, 52, 0.55)';
  ctx.stroke();

  const keys = Object.keys(master.conditions ?? {});
  const total = Math.max(1, keys.length);
  for (let i = 0; i < keys.length; i += 1) {
    const angle = (i * Math.PI * 2) / total - Math.PI / 2;
    const px = ringX + Math.cos(angle) * ringR;
    const py = ringY + Math.sin(angle) * ringR;
    const lit = Boolean(master.conditions[keys[i]]);
    ctx.beginPath();
    ctx.arc(px, py, lit ? 4 : 3, 0, Math.PI * 2);
    ctx.fillStyle = lit ? THEME.goldenSunlight : THEME.cavityDeep;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = lit ? THEME.sunlightCore : THEME.antiqueBrass;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = activated ? THEME.goldenSunlight : THEME.ivoryText;
  ctx.font = '600 9px Georgia, serif';
  ctx.fillText(
    `${master.label} (${master.metCount}/${master.totalCount})`,
    ringX,
    ringY - ringR - 10
  );

  ctx.restore();
}

function drawCompletionOverlay(ctx, scene, state, timeSeconds, completionFeedback, levelConfig = null) {
  if (state?.status !== 'completed') {
    return;
  }

  const { cx, cy, innerRadius } = scene;
  const elapsedSec =
    completionFeedback?.completedAtMs && typeof completionFeedback.nowMs === 'number'
      ? Math.max(0, (completionFeedback.nowMs - completionFeedback.completedAtMs) / 1000)
      : timeSeconds;
  const pulse = 0.9 + 0.1 * Math.sin(elapsedSec * 4);
  const celebration = completionFeedback?.celebration ?? null;
  const revealFactor = Math.min(1, elapsedSec / 0.32);

  ctx.save();
  if (typeof ctx.globalAlpha === 'number') {
    ctx.globalAlpha = 0.45 + 0.55 * revealFactor;
  }

  // Golden celebration aura along the pocketwatch dial
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius - 4, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = `rgba(255, 217, 112, ${(0.55 * pulse).toFixed(3)})`;
  ctx.stroke();

  // Orbiting celebratory golden spark motes around the chamber rim
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI * 2) / 8 + elapsedSec * 0.45;
    const sparkR = innerRadius * 0.86;
    const sx = cx + Math.cos(angle) * sparkR;
    const sy = cy + Math.sin(angle) * sparkR;

    ctx.beginPath();
    ctx.arc(sx, sy, 2.5 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = THEME.sunlightCore;
    ctx.fill();
  }

  // Steampunk brass completion plaque (slightly raised so DOM buttons sit cleanly below)
  const boxW = Math.min(340, innerRadius * 1.48);
  const boxH = 88;
  const boxX = cx - boxW / 2;
  const boxY = cy - boxH / 2 - 14;

  ctx.fillStyle = 'rgba(13, 12, 15, 0.9)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = THEME.goldenSunlight;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 1;
  ctx.strokeStyle = THEME.agedBronze;
  ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);

  drawScrew(ctx, boxX + 10, boxY + 10, 2.4);
  drawScrew(ctx, boxX + boxW - 10, boxY + 10, 2.4);
  drawScrew(ctx, boxX + 10, boxY + boxH - 10, 2.4);
  drawScrew(ctx, boxX + boxW - 10, boxY + boxH - 10, 2.4);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const levelNum = levelConfig?.id ?? state.currentLevel ?? 1;
  const levelName = (levelConfig?.name ?? 'THE FIRST REFLECTION').toUpperCase();
  const isFinalLevel = levelNum >= 5;

  if (isFinalLevel) {
    // Secondary ruby-gold celebration halo for the final Horological Masterpiece victory
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius - 10, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(186, 56, 68, ${(0.75 * pulse).toFixed(3)})`;
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 - elapsedSec * 0.35;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * (innerRadius - 10), cy + Math.sin(a) * (innerRadius - 10), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = THEME.rubyJewel;
      ctx.fill();
    }
  }

  ctx.fillStyle = THEME.goldenSunlight;
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText(
    isFinalLevel ? 'GAME COMPLETED!' : 'LEVEL COMPLETED!',
    cx,
    boxY + 26
  );

  ctx.fillStyle = THEME.ivoryText;
  ctx.font = '11px Georgia, serif';
  ctx.fillText(
    isFinalLevel
      ? 'ALL 5 CHAMBERS SOLVED'
      : `LEVEL ${levelNum} COMPLETE · ${levelName} SOLVED`,
    cx,
    boxY + 48
  );

  ctx.fillStyle = THEME.mutedIvory;
  ctx.font = '11px Georgia, serif';
  ctx.fillText(
    celebration?.active && !isFinalLevel
      ? 'Engaging Next Chamber...'
      : isFinalLevel
        ? 'All Clockwork Chambers Harmonized'
        : 'Press R or Click Reset Level to Replay',
    cx,
    boxY + 68
  );

  ctx.restore();
}

function drawPauseOverlay(ctx, scene, state) {
  if (state?.status !== 'paused') {
    return;
  }

  const { cx, cy, innerRadius } = scene;
  const boxW = Math.min(300, innerRadius * 1.32);
  const boxH = 74;
  const boxX = cx - boxW / 2;
  const boxY = cy - boxH / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 9, 12, 0.55)';
  ctx.fill();

  ctx.fillStyle = 'rgba(16, 14, 18, 0.94)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.antiqueBrass;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = THEME.goldenSunlight;
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText('CHAMBER PAUSED', cx, boxY + 27);

  ctx.fillStyle = THEME.mutedIvory;
  ctx.font = '11px Georgia, serif';
  ctx.fillText('Press Esc to Resume', cx, boxY + 51);
  ctx.restore();
}

/**
 * Traces the sunbeam against active reflectors, receivers, and escapement occluders,
 * updating receiver illumination state.
 *
 * @param {object} state
 * @param {ReturnType<typeof createScene>} scene
 * @param {object | null} [levelConfig=null]
 */
export function computeOpticalTrace(state, scene, levelConfig = null) {
  const activeReflectors = state?.reflectors?.length
    ? state.reflectors
    : levelConfig?.reflectors ?? scene.opticalDemo.reflectors;
  const activeReceivers = state?.receivers?.length
    ? state.receivers
    : levelConfig?.receivers ?? scene.opticalDemo.receivers;
  const activeEscapements = state?.escapements?.length
    ? state.escapements
    : levelConfig?.escapements ?? [];
  const activeOccluders = getEscapementOccluderSegments(activeEscapements);
  const sunSource = state?.sunSource ?? levelConfig?.sunSource ?? scene.opticalDemo.sunSource;

  const trace = traceSunbeam({
    origin: { x: sunSource.x, y: sunSource.y },
    direction: sunSource.direction,
    maxLength: sunSource.maxLength,
    maxReflections: sunSource.maxReflections,
    intensity: sunSource.intensity,
    reflectors: activeReflectors,
    receivers: activeReceivers,
    occluders: activeOccluders,
    chamberBounds: {
      cx: scene.cx,
      cy: scene.cy,
      radius: scene.innerRadius,
    },
  });

  applyReceiverIllumination(activeReceivers, trace.illuminatedReceiverIds);
  return {
    trace,
    sunSource,
    activeReflectors,
    activeReceivers,
    activeEscapements,
  };
}

function drawCelebrationEffects(ctx, scene, celebration, width, height) {
  if (!celebration || !celebration.active || typeof ctx?.save !== 'function') {
    return;
  }

  const viewCx = scene?.viewCx ?? scene?.cx ?? width * 0.5;
  const viewCy = scene?.viewCy ?? scene?.cy ?? height * 0.54;
  const watchRadius = (scene?.innerRadius ?? 220) * (scene?.watchZoom ?? 1);
  const burstAlpha = Math.max(0, Math.min(1, celebration.burstAlpha ?? 0));
  const progress = Math.max(0, Math.min(1, celebration.progress ?? 0));

  ctx.save();

  // Golden radial celebratory glow & expanding shockwave halo
  if (burstAlpha > 0.01) {
    const glowRadius = watchRadius * (0.4 + 0.85 * Math.min(1, progress * 2.2));
    if (typeof ctx.createRadialGradient === 'function') {
      const glow = ctx.createRadialGradient(viewCx, viewCy, 6, viewCx, viewCy, Math.max(18, glowRadius));
      glow.addColorStop(0, `rgba(255, 244, 194, ${(burstAlpha * 0.48).toFixed(3)})`);
      glow.addColorStop(0.55, `rgba(255, 217, 112, ${(burstAlpha * 0.24).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(200, 155, 60, 0)');
      ctx.beginPath();
      ctx.arc(viewCx, viewCy, glowRadius, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(viewCx, viewCy, Math.max(10, watchRadius * (0.35 + progress * 1.15)), 0, Math.PI * 2);
    ctx.lineWidth = celebration.isFinal ? 3 : 2;
    ctx.strokeStyle = `rgba(255, 224, 130, ${(burstAlpha * 0.65).toFixed(3)})`;
    ctx.stroke();
  }

  // Confetti paper pieces & sparkling golden particles
  const particles = Array.isArray(celebration.particles) ? celebration.particles : [];
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (!p || p.alpha <= 0.01) {
      continue;
    }

    ctx.save();
    if (typeof ctx.globalAlpha === 'number') {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    }

    if (p.kind === 'paper') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      // Tumble ribbon foreshortening without allocations
      const tiltScale = 0.35 + 0.65 * Math.abs(Math.cos(p.flutterPhase));
      const h = p.h * tiltScale;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -h * 0.5, p.w, h);
    } else {
      const twinkle = 0.55 + 0.45 * Math.sin(p.twinklePhase);
      const r = p.radius * twinkle;
      // Soft halo around diamond glint
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 224, 138, ${(0.28 * p.alpha * twinkle).toFixed(3)})`;
      ctx.fill();

      // Crisp 4-point star sparkle
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r * 1.6);
      ctx.lineTo(p.x + r * 0.55, p.y);
      ctx.lineTo(p.x, p.y + r * 1.6);
      ctx.lineTo(p.x - r * 0.55, p.y);
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawLevelTransitionEffects(ctx, scene, transition) {
  if (!transition || !transition.active || typeof ctx?.save !== 'function') {
    return;
  }

  const cx = scene?.cx ?? 480;
  const cy = scene?.cy ?? 300;
  const innerRadius = scene?.innerRadius ?? 220;
  const outerRadius = scene?.outerRadius ?? 248;
  const progress = Math.max(0, Math.min(1, transition.progress ?? 0));
  const dimAlpha = Math.max(0, Math.min(0.85, transition.dimAlpha ?? 0));
  const goldenAlpha = Math.max(0, Math.min(0.9, transition.goldenAlpha ?? 0));
  const handAngleOffset = transition.handAngleOffset ?? 0;

  ctx.save();

  // 1. Dimming veil across the pocketwatch dial
  if (dimAlpha > 0.005) {
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius + 2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(10, 7, 4, ${dimAlpha.toFixed(3)})`;
    ctx.fill();
  }

  // 2. Golden clockwork radial flare across the chamber midpoint bridge
  if (goldenAlpha > 0.01) {
    const burstRadius = innerRadius * (0.35 + 0.68 * Math.sin(progress * Math.PI));
    if (typeof ctx.createRadialGradient === 'function') {
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(12, burstRadius));
      glow.addColorStop(0, `rgba(255, 245, 204, ${(goldenAlpha * 0.92).toFixed(3)})`);
      glow.addColorStop(0.42, `rgba(244, 198, 92, ${(goldenAlpha * 0.56).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(218, 165, 32, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, burstRadius, 0, Math.PI * 2);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    // Expanding brass iris ring
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, burstRadius * 0.86), 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = `rgba(248, 214, 128, ${(goldenAlpha * 0.78).toFixed(3)})`;
    ctx.stroke();
  }

  // 3. Sweeping pocketwatch hour & minute hands
  const handAlpha = Math.min(1, Math.sin(progress * Math.PI) * 1.35 + 0.2);
  const minuteAngle = -Math.PI / 2 + handAngleOffset;
  const hourAngle = -Math.PI * 0.8 + handAngleOffset * 0.25;

  // Hour hand
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(hourAngle) * 14, cy - Math.sin(hourAngle) * 14);
  ctx.lineTo(cx + Math.cos(hourAngle) * (innerRadius * 0.44), cy + Math.sin(hourAngle) * (innerRadius * 0.44));
  ctx.lineWidth = 5;
  ctx.strokeStyle = `rgba(214, 166, 76, ${handAlpha.toFixed(3)})`;
  ctx.stroke();

  // Minute hand
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(minuteAngle) * 18, cy - Math.sin(minuteAngle) * 18);
  ctx.lineTo(cx + Math.cos(minuteAngle) * (innerRadius * 0.72), cy + Math.sin(minuteAngle) * (innerRadius * 0.72));
  ctx.lineWidth = 3;
  ctx.strokeStyle = `rgba(247, 224, 168, ${handAlpha.toFixed(3)})`;
  ctx.stroke();

  // Central ruby pivot cap
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = THEME.rubyJewel;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = THEME.brightBrass;
  ctx.stroke();

  // Outer bezel pulse rim
  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius - 4, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = `rgba(245, 201, 108, ${(0.28 + goldenAlpha * 0.45).toFixed(3)})`;
  ctx.stroke();

  ctx.restore();
}

function renderStaticCasing(ctx, width, height, scene) {
  drawWorkshopBackdrop(ctx, width, height);
  const transformed = applyWatchTransform(ctx, scene);
  drawPocketwatchCasing(ctx, scene);
  if (transformed) {
    ctx.restore();
  }
}

function drawStaticPocketwatchLayer(ctx, width, height, scene) {
  if (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof ctx.drawImage === 'function' &&
    scene
  ) {
    let cached = scene._staticLayer;
    if (
      !cached ||
      cached.width !== width ||
      cached.height !== height ||
      cached.zoom !== (scene.watchZoom ?? 1)
    ) {
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const offCtx = typeof offscreen.getContext === 'function' ? offscreen.getContext('2d') : null;
      if (offCtx) {
        renderStaticCasing(offCtx, width, height, scene);
        cached = { canvas: offscreen, width, height, zoom: scene.watchZoom ?? 1 };
        scene._staticLayer = cached;
      }
    }
    if (cached?.canvas) {
      ctx.drawImage(cached.canvas, 0, 0);
      return;
    }
  }

  renderStaticCasing(ctx, width, height, scene);
}

/**
 * Renders the full steampunk pocketwatch environment, active level objects,
 * sunbeam reflection paths, reflectors, solar receivers, gravity indicator,
 * completion celebration, and optional non-gameplay input feedback.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {object} state
 * @param {number} [timeSeconds=0]
 * @param {ReturnType<typeof createScene>} [scene]
 * @param {object | null} [inputFeedback=null]
 * @param {object | null} [gravityFeedback=null]
 * @param {object | null} [levelConfig=null]
 * @param {object | null} [completionFeedback=null]
 * @param {object | null} [precomputedOptical=null]
 */
export function renderEnvironment(
  ctx,
  width,
  height,
  state,
  timeSeconds = 0,
  scene = createScene(width, height),
  inputFeedback = null,
  gravityFeedback = null,
  levelConfig = null,
  completionFeedback = null,
  precomputedOptical = null
) {
  if (
    levelConfig?.adventure === 'secret' ||
    levelConfig?.theme === 'dark-fantasy' ||
    state?.adventure === 'secret'
  ) {
    return renderSecretEnvironment(
      ctx,
      width,
      height,
      state,
      timeSeconds,
      scene,
      inputFeedback,
      gravityFeedback,
      levelConfig,
      completionFeedback,
      precomputedOptical
    );
  }

  drawStaticPocketwatchLayer(ctx, width, height, scene);

  const transition = completionFeedback?.transition ?? null;
  const gearTimeSeconds = transition?.active
    ? timeSeconds + (transition.handAngleOffset ?? 0) * 0.45
    : timeSeconds;

  const watchTransformed = applyWatchTransform(ctx, scene);

  for (const gear of scene.gears) {
    drawGear(ctx, gear, computeGearAngle(gear, gearTimeSeconds));
  }

  if (levelConfig?.decorativeObjects) {
    drawLevelDecorations(ctx, levelConfig.decorativeObjects, gearTimeSeconds);
  }

  drawMechanicalComponents(ctx, scene, gearTimeSeconds);

  if (levelConfig?.masterMechanism) {
    drawMasterMechanism(ctx, scene, levelConfig.masterMechanism, timeSeconds);
  }

  if (levelConfig?.obstacles) {
    drawStaticObstacles(ctx, levelConfig.obstacles);
  }

  const activeHazards = state?.hazards?.length
    ? state.hazards
    : levelConfig?.hazards ?? [];
  if (activeHazards.length > 0) {
    drawMainspringHazards(ctx, activeHazards, timeSeconds);
  }

  if (levelConfig?.gravityBody) {
    drawGravityBody(ctx, levelConfig.gravityBody, completionFeedback?.hazardCollision ?? null);
  }

  const optical =
    precomputedOptical && precomputedOptical.trace
      ? precomputedOptical
      : computeOpticalTrace(state, scene, levelConfig);
  const { trace, sunSource, activeReflectors, activeReceivers, activeEscapements } = optical;

  drawSunlightSource(ctx, scene, timeSeconds, sunSource);
  drawSunbeamTrace(ctx, trace, timeSeconds);
  drawEscapementMechanisms(ctx, activeEscapements, timeSeconds);

  const selectedReflectorId = inputFeedback?.selectedReflectorId ?? null;
  for (const reflector of activeReflectors) {
    drawReflector(ctx, reflector, reflector.id === selectedReflectorId);
  }
  for (const receiver of activeReceivers) {
    drawReceiver(ctx, receiver, timeSeconds);
  }

  if (
    completionFeedback?.lastCollisionResetAtMs !== null &&
    completionFeedback?.lastCollisionResetAtMs !== undefined &&
    typeof completionFeedback.nowMs === 'number'
  ) {
    const resetAgeMs = completionFeedback.nowMs - completionFeedback.lastCollisionResetAtMs;
    if (resetAgeMs >= 0 && resetAgeMs < 550) {
      const flashAlpha = (1 - resetAgeMs / 550) * 0.72;
      ctx.save();
      ctx.beginPath();
      ctx.arc(scene.cx, scene.cy, scene.innerRadius - 3, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(186, 56, 68, ${flashAlpha.toFixed(3)})`;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawDialInscription(ctx, scene, state, levelConfig);
  drawGravityIndicator(ctx, scene, state, gravityFeedback);
  drawPauseOverlay(ctx, scene, state);
  if (!transition?.active) {
    drawCompletionOverlay(ctx, scene, state, timeSeconds, completionFeedback, levelConfig);
  }
  drawLevelTransitionEffects(ctx, scene, transition);

  if (watchTransformed) {
    ctx.restore();
  }

  drawCelebrationEffects(ctx, scene, completionFeedback?.celebration ?? null, width, height);
  drawCanvasCornerLabels(ctx, scene, levelConfig);
  drawInputFeedback(ctx, inputFeedback);

  return trace;
}
