import { DARK_FANTASY_THEME } from './config.js';
import { getGravityState } from './gravity.js';
import { getEscapementOccluderSegments } from './mechanisms/escapement.js';
import { createSunSource, traceSunbeam } from './light.js';
import { applyReceiverIllumination } from './receivers.js';

const RUNE_SYMBOLS = ['ᛟ', 'ᚦ', 'ᚱ', 'ᛉ', 'ᛞ', 'ᛊ', 'ᚹ', 'ᛈ', 'ᛗ', 'ᛚ', 'ᛏ', 'ᛇ'];

function applySecretWatchTransform(ctx, scene) {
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

function drawCavernBackdrop(ctx, width, height) {
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    40,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  bgGrad.addColorStop(0, '#141726');
  bgGrad.addColorStop(0.55, '#0b0d15');
  bgGrad.addColorStop(1, DARK_FANTASY_THEME.obsidianBg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle carved ashlar stone courses in the background darkness
  ctx.save();
  ctx.strokeStyle = 'rgba(77, 226, 255, 0.045)';
  ctx.lineWidth = 1;
  const rowH = 54;
  for (let y = 0; y < height; y += rowH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    const offset = (Math.floor(y / rowH) % 2) * 48;
    for (let x = offset; x < width; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAncientStoneChamber(ctx, scene) {
  const { cx, cy, outerRadius, innerRadius } = scene;
  ctx.save();

  // Deep shadow aura beneath the monolithic stone ring
  ctx.beginPath();
  ctx.arc(cx, cy + 5, outerRadius + 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fill();

  // Carved stone keystone crown at top of chamber
  ctx.beginPath();
  ctx.arc(cx, cy - outerRadius - 10, outerRadius * 0.075, 0, Math.PI * 2);
  ctx.fillStyle = DARK_FANTASY_THEME.stoneSlab;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneViolet;
  ctx.stroke();

  // Outer dark charcoal stone arch ring
  const stoneGrad = ctx.createLinearGradient(
    cx - outerRadius,
    cy - outerRadius,
    cx + outerRadius,
    cy + outerRadius
  );
  stoneGrad.addColorStop(0, '#2a2f43');
  stoneGrad.addColorStop(0.45, '#191c29');
  stoneGrad.addColorStop(1, '#0c0d14');

  ctx.beginPath();
  ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = stoneGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#38405c';
  ctx.stroke();

  // Chiseled radial stone joints around perimeter
  const segmentCount = 24;
  const chapterRadius = outerRadius * 0.93;
  for (let i = 0; i < segmentCount; i += 1) {
    const a = (i * Math.PI * 2) / segmentCount - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * innerRadius, cy + Math.sin(a) * innerRadius);
    ctx.lineTo(cx + Math.cos(a) * outerRadius, cy + Math.sin(a) * outerRadius);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(5, 6, 10, 0.75)';
    ctx.stroke();
  }

  // Glowing runic conduit ring
  ctx.beginPath();
  ctx.arc(cx, cy, chapterRadius, 0, Math.PI * 2);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(77, 226, 255, 0.34)';
  ctx.stroke();

  // Etched Elder Runes around the stone ring
  const runeR = (chapterRadius + innerRadius) * 0.5;
  ctx.font = `600 ${Math.round(outerRadius * 0.062)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < RUNE_SYMBOLS.length; i += 1) {
    const angle = (i * Math.PI * 2) / RUNE_SYMBOLS.length - Math.PI / 2;
    const rx = cx + Math.cos(angle) * runeR;
    const ry = cy + Math.sin(angle) * runeR;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(77, 226, 255, 0.85)' : 'rgba(196, 138, 255, 0.85)';
    ctx.fillText(RUNE_SYMBOLS[i], rx, ry);
  }

  // Recessed interior stone cavity
  const cavityGrad = ctx.createRadialGradient(cx, cy - 16, 18, cx, cy, innerRadius);
  cavityGrad.addColorStop(0, '#141726');
  cavityGrad.addColorStop(0.68, DARK_FANTASY_THEME.stoneDeep);
  cavityGrad.addColorStop(1, DARK_FANTASY_THEME.stoneShadow);

  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = cavityGrad;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = 'rgba(157, 107, 255, 0.65)';
  ctx.stroke();

  // Inner abyssal shadow rim vignette
  const rimGrad = ctx.createRadialGradient(
    cx,
    cy,
    innerRadius * 0.7,
    cx,
    cy,
    innerRadius
  );
  rimGrad.addColorStop(0, 'rgba(5, 6, 10, 0)');
  rimGrad.addColorStop(1, 'rgba(3, 4, 8, 0.62)');
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  ctx.restore();
}

function renderStaticSecretChamber(ctx, width, height, scene) {
  drawCavernBackdrop(ctx, width, height);
  const transformed = applySecretWatchTransform(ctx, scene);
  drawAncientStoneChamber(ctx, scene);
  if (transformed) {
    ctx.restore();
  }
}

function drawStaticSecretLayer(ctx, width, height, scene) {
  if (
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    typeof ctx.drawImage === 'function' &&
    scene
  ) {
    let cached = scene._secretStaticLayer;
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
        renderStaticSecretChamber(offCtx, width, height, scene);
        cached = { canvas: offscreen, width, height, zoom: scene.watchZoom ?? 1 };
        scene._secretStaticLayer = cached;
      }
    }
    if (cached?.canvas) {
      ctx.drawImage(cached.canvas, 0, 0);
      return;
    }
  }

  renderStaticSecretChamber(ctx, width, height, scene);
}

function drawAtmosphericFogAndParticles(ctx, scene, timeSeconds) {
  const { cx, cy, innerRadius } = scene;
  ctx.save();

  if (typeof ctx.clip === 'function') {
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius - 2, 0, Math.PI * 2);
    ctx.clip();
  }

  // Drifting blue-violet atmospheric fog wisps
  for (let i = 0; i < 3; i += 1) {
    const phase = timeSeconds * (0.18 + i * 0.06) + i * 2.1;
    const fx = cx + Math.cos(phase) * (innerRadius * (0.28 + i * 0.1));
    const fy = cy + Math.sin(phase * 0.8) * (innerRadius * (0.22 + i * 0.08));
    const fogR = innerRadius * (0.58 - i * 0.07);
    const fogGrad = ctx.createRadialGradient(fx, fy, 8, fx, fy, fogR);
    const colorRgb = i % 2 === 0 ? '77, 226, 255' : '157, 107, 255';
    fogGrad.addColorStop(0, `rgba(${colorRgb}, 0.085)`);
    fogGrad.addColorStop(0.55, `rgba(${colorRgb}, 0.03)`);
    fogGrad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.beginPath();
    ctx.arc(fx, fy, fogR, 0, Math.PI * 2);
    ctx.fillStyle = fogGrad;
    ctx.fill();
  }

  // Floating magical particles across the chamber
  const count = 20;
  for (let i = 0; i < count; i += 1) {
    const baseAngle = (i / count) * Math.PI * 2;
    const radialRatio = 0.2 + ((i * 37) % 70) / 100;
    const orbit = baseAngle + timeSeconds * (0.08 + (i % 4) * 0.03);
    const px = cx + Math.cos(orbit) * innerRadius * radialRatio;
    const py =
      cy +
      Math.sin(orbit * 1.15) * innerRadius * radialRatio +
      Math.sin(timeSeconds * 1.4 + i) * 6;
    const pulse = 0.45 + 0.55 * Math.sin(timeSeconds * 2.6 + i * 1.3);
    const r = 1.1 + (i % 3) * 0.65;
    const isCyan = i % 2 === 0;

    ctx.beginPath();
    ctx.arc(px, py, r * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = isCyan
      ? `rgba(77, 226, 255, ${(0.22 * pulse).toFixed(3)})`
      : `rgba(196, 138, 255, ${(0.22 * pulse).toFixed(3)})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = isCyan ? DARK_FANTASY_THEME.runeCore : DARK_FANTASY_THEME.crystalAmethyst;
    ctx.fill();
  }

  ctx.restore();
}

function drawRuneSigil(ctx, deco, timeSeconds) {
  const { x, y, radius, speed = 0.15, color = DARK_FANTASY_THEME.arcaneBlue } = deco;
  const rot = timeSeconds * speed;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = color === DARK_FANTASY_THEME.arcaneBlue
    ? 'rgba(77, 226, 255, 0.32)'
    : 'rgba(157, 107, 255, 0.34)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = 'rgba(228, 236, 255, 0.22)';
  ctx.stroke();
  ctx.setLineDash([]);

  // Inscribed arcane hexagram star lines
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * radius * 0.7;
    const py = Math.sin(a) * radius * 0.7;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(157, 107, 255, 0.28)';
  ctx.stroke();

  ctx.restore();
}

function drawCrystalCluster(ctx, deco, timeSeconds) {
  const { x, y, radius = 18, color = DARK_FANTASY_THEME.crystalAmethyst } = deco;
  const pulse = 0.8 + 0.2 * Math.sin(timeSeconds * 2.5 + x * 0.03);
  ctx.save();
  ctx.translate(x, y);

  // Crystal ambient halo
  const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, radius * 1.9);
  aura.addColorStop(
    0,
    color === DARK_FANTASY_THEME.arcaneBlue
      ? `rgba(77, 226, 255, ${(0.28 * pulse).toFixed(3)})`
      : `rgba(196, 138, 255, ${(0.28 * pulse).toFixed(3)})`
  );
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.9, 0, Math.PI * 2);
  ctx.fillStyle = aura;
  ctx.fill();

  const shards = [
    { angle: -0.35, len: radius * 0.9, w: radius * 0.28 },
    { angle: 0.05, len: radius * 1.15, w: radius * 0.34 },
    { angle: 0.44, len: radius * 0.82, w: radius * 0.26 },
  ];
  for (const s of shards) {
    ctx.save();
    ctx.rotate(s.angle);
    ctx.beginPath();
    ctx.moveTo(0, -s.len);
    ctx.lineTo(s.w, -s.len * 0.15);
    ctx.lineTo(s.w * 0.65, s.len * 0.35);
    ctx.lineTo(-s.w * 0.65, s.len * 0.35);
    ctx.lineTo(-s.w, -s.len * 0.15);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = DARK_FANTASY_THEME.runeCore;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawSecretDecorations(ctx, decorativeObjects, timeSeconds) {
  if (!Array.isArray(decorativeObjects)) {
    return;
  }
  for (const obj of decorativeObjects) {
    if (obj?.kind === 'rune-sigil') {
      drawRuneSigil(ctx, obj, timeSeconds);
    } else if (obj?.kind === 'crystal-cluster') {
      drawCrystalCluster(ctx, obj, timeSeconds);
    }
  }
}

function drawStoneObstacles(ctx, obstacles) {
  if (!Array.isArray(obstacles) || obstacles.length === 0) {
    return;
  }
  ctx.save();
  for (const obs of obstacles) {
    // Dramatic cast shadow
    ctx.fillStyle = 'rgba(2, 3, 7, 0.58)';
    ctx.fillRect(obs.x + 4, obs.y + 5, obs.width, obs.height);

    const grad = ctx.createLinearGradient(obs.x, obs.y, obs.x, obs.y + obs.height);
    grad.addColorStop(0, '#2a2f44');
    grad.addColorStop(0.5, '#191d2b');
    grad.addColorStop(1, '#0e1018');
    ctx.fillStyle = grad;
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#485278';
    ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);

    // Glowing arcane fissure line down stone slab
    ctx.beginPath();
    ctx.moveTo(obs.x + 6, obs.y + obs.height * 0.5);
    ctx.lineTo(obs.x + obs.width - 6, obs.y + obs.height * 0.5);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(77, 226, 255, 0.42)';
    ctx.stroke();
  }
  ctx.restore();
}

function drawArcaneSource(ctx, scene, timeSeconds, sunSource) {
  if (!sunSource) {
    return;
  }
  const pulse = 0.88 + 0.12 * Math.sin(timeSeconds * 3.1);
  const { x, y } = sunSource;

  ctx.save();
  const aura = ctx.createRadialGradient(x, y, 3, x, y, 44 * pulse);
  aura.addColorStop(0, 'rgba(230, 247, 255, 0.95)');
  aura.addColorStop(0.35, 'rgba(77, 226, 255, 0.52)');
  aura.addColorStop(0.7, 'rgba(157, 107, 255, 0.22)');
  aura.addColorStop(1, 'rgba(157, 107, 255, 0)');
  ctx.beginPath();
  ctx.arc(x, y, 44 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = aura;
  ctx.fill();

  // Stone portal ring
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fillStyle = DARK_FANTASY_THEME.stoneSlab;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.stroke();

  // Inner luminous orb
  ctx.beginPath();
  ctx.arc(x, y, 7.5 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = DARK_FANTASY_THEME.runeCore;
  ctx.fill();
  ctx.restore();
}

function drawArcaneBeamTrace(ctx, trace, timeSeconds) {
  if (!trace || !Array.isArray(trace.segments) || trace.segments.length === 0) {
    return;
  }
  const shimmer = 0.92 + 0.08 * Math.sin(timeSeconds * 4.5);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const segment of trace.segments) {
    const strength = Math.max(0.2, (segment.intensity ?? 1) * shimmer);

    // Outer violet-indigo energy bloom
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 12;
    ctx.strokeStyle = `rgba(157, 107, 255, ${(0.24 * strength).toFixed(3)})`;
    ctx.stroke();

    // Mid arcane cyan stream
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = `rgba(77, 226, 255, ${(0.68 * strength).toFixed(3)})`;
    ctx.stroke();

    // Crisp luminous white-cyan core
    ctx.beginPath();
    ctx.moveTo(segment.start.x, segment.start.y);
    ctx.lineTo(segment.end.x, segment.end.y);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = `rgba(230, 247, 255, ${(0.96 * strength).toFixed(3)})`;
    ctx.stroke();
  }

  for (const point of trace.reflectionPoints) {
    const glow = ctx.createRadialGradient(point.x, point.y, 1, point.x, point.y, 16);
    glow.addColorStop(0, 'rgba(230, 247, 255, 0.95)');
    glow.addColorStop(0.45, 'rgba(77, 226, 255, 0.55)');
    glow.addColorStop(1, 'rgba(157, 107, 255, 0)');
    ctx.beginPath();
    ctx.arc(point.x, point.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = DARK_FANTASY_THEME.runeCore;
    ctx.fill();
  }

  for (const segment of trace.segments) {
    if (segment.hitType !== 'occluder') {
      continue;
    }
    ctx.beginPath();
    ctx.arc(segment.end.x, segment.end.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(217, 72, 138, 0.45)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(segment.end.x, segment.end.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = DARK_FANTASY_THEME.runeCore;
    ctx.fill();
  }

  ctx.restore();
}

function drawArcaneMirror(ctx, reflector, isSelected, illuminated) {
  if (!reflector || !reflector.active) {
    return;
  }
  const half = reflector.length / 2;
  const dx = Math.cos(reflector.angle) * half;
  const dy = Math.sin(reflector.angle) * half;

  ctx.save();

  // Drop shadow under crystal mirror mount
  ctx.beginPath();
  ctx.moveTo(reflector.x - dx + 3, reflector.y - dy + 4);
  ctx.lineTo(reflector.x + dx + 3, reflector.y + dy + 4);
  ctx.lineWidth = (reflector.thickness ?? 9) + 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(2, 3, 8, 0.55)';
  ctx.stroke();

  if (illuminated) {
    const aura = ctx.createRadialGradient(
      reflector.x,
      reflector.y,
      4,
      reflector.x,
      reflector.y,
      half + 18
    );
    aura.addColorStop(0, 'rgba(77, 226, 255, 0.34)');
    aura.addColorStop(1, 'rgba(157, 107, 255, 0)');
    ctx.beginPath();
    ctx.arc(reflector.x, reflector.y, half + 18, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();
  }

  if (isSelected) {
    ctx.beginPath();
    ctx.arc(reflector.x, reflector.y, half + 11, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(77, 226, 255, 0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(reflector.x, reflector.y, half + 16, 0, Math.PI * 2);
    ctx.lineWidth = 1.25;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = DARK_FANTASY_THEME.crystalAmethyst;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Dark carved rune housing
  ctx.beginPath();
  ctx.moveTo(reflector.x - dx, reflector.y - dy);
  ctx.lineTo(reflector.x + dx, reflector.y + dy);
  ctx.lineWidth = (reflector.thickness ?? 9) + 3;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#252a3f';
  ctx.stroke();

  // Polished arcane crystal mirror face
  ctx.beginPath();
  ctx.moveTo(reflector.x - dx, reflector.y - dy);
  ctx.lineTo(reflector.x + dx, reflector.y + dy);
  ctx.lineWidth = Math.max(4, (reflector.thickness ?? 9) - 2);
  ctx.strokeStyle = illuminated
    ? DARK_FANTASY_THEME.runeCore
    : reflector.accentColor ?? DARK_FANTASY_THEME.arcaneBlue;
  ctx.stroke();

  // Center amethyst pivot jewel
  ctx.beginPath();
  ctx.arc(reflector.x, reflector.y, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = DARK_FANTASY_THEME.arcaneViolet;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = DARK_FANTASY_THEME.runeCore;
  ctx.stroke();

  if (reflector.label) {
    ctx.font = '600 11px Georgia, serif';
    ctx.fillStyle = DARK_FANTASY_THEME.silverText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(reflector.label, reflector.x, reflector.y - half * 0.72 - 12);
  }

  ctx.restore();
}

function drawAncientDoorReceiver(ctx, receiver, timeSeconds) {
  if (!receiver || !receiver.active) {
    return;
  }
  const { x, y, radius, illuminated, label } = receiver;
  const pulse = 0.85 + 0.15 * Math.sin(timeSeconds * 4.2);

  ctx.save();

  if (illuminated) {
    const halo = ctx.createRadialGradient(x, y, 4, x, y, radius * 2.2 * pulse);
    halo.addColorStop(0, 'rgba(230, 247, 255, 0.95)');
    halo.addColorStop(0.45, 'rgba(77, 226, 255, 0.65)');
    halo.addColorStop(0.8, 'rgba(157, 107, 255, 0.28)');
    halo.addColorStop(1, 'rgba(157, 107, 255, 0)');
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.2 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
  }

  // Ancient stone archway silhouette around doorway
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1f30';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = illuminated
    ? DARK_FANTASY_THEME.arcaneBlue
    : DARK_FANTASY_THEME.stoneTrim;
  ctx.stroke();

  // Inner mystical doorway portal
  const coreGrad = ctx.createRadialGradient(x, y, 2, x, y, radius);
  if (illuminated) {
    coreGrad.addColorStop(0, DARK_FANTASY_THEME.runeCore);
    coreGrad.addColorStop(0.55, DARK_FANTASY_THEME.arcaneBlue);
    coreGrad.addColorStop(1, DARK_FANTASY_THEME.arcaneViolet);
  } else {
    coreGrad.addColorStop(0, '#232842');
    coreGrad.addColorStop(0.7, '#121524');
    coreGrad.addColorStop(1, '#090b12');
  }
  ctx.beginPath();
  ctx.arc(x, y, radius - 3, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Twin ancient door leaf seam & runes
  ctx.beginPath();
  ctx.moveTo(x, y - radius + 5);
  ctx.lineTo(x, y + radius - 5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = illuminated
    ? 'rgba(230, 247, 255, 0.85)'
    : 'rgba(157, 107, 255, 0.45)';
  ctx.stroke();

  if (label) {
    ctx.font = '600 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = illuminated ? DARK_FANTASY_THEME.arcaneBlue : DARK_FANTASY_THEME.mutedSilver;
    ctx.fillText(label, x, y + radius + 12);
  }

  ctx.restore();
}

function drawRuneEscapement(ctx, escapements, timeSeconds) {
  if (!Array.isArray(escapements) || escapements.length === 0) {
    return;
  }
  ctx.save();
  for (const esc of escapements) {
    if (!esc || !esc.active) continue;
    const isReleased = esc.state === 'exit-released';
    const angle = isReleased ? esc.releaseAngle : esc.lockAngle;
    const endX = esc.x + Math.cos(angle) * esc.armLength;
    const endY = esc.y + Math.sin(angle) * esc.armLength;
    const pulse = 0.8 + 0.2 * Math.sin(timeSeconds * 3.5);

    // Runic gate bar
    ctx.beginPath();
    ctx.moveTo(esc.x, esc.y);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = isReleased ? 'rgba(77, 226, 255, 0.85)' : 'rgba(217, 72, 138, 0.9)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(esc.x, esc.y);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = DARK_FANTASY_THEME.runeCore;
    ctx.stroke();

    // Pivot rune lock
    ctx.beginPath();
    ctx.arc(esc.x, esc.y, 10 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = DARK_FANTASY_THEME.stoneSlab;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isReleased ? DARK_FANTASY_THEME.arcaneBlue : DARK_FANTASY_THEME.arcaneViolet;
    ctx.stroke();

    if (esc.label) {
      ctx.font = '600 10px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isReleased ? DARK_FANTASY_THEME.arcaneBlue : DARK_FANTASY_THEME.silverText;
      ctx.fillText(esc.label, esc.x, esc.y + 20);
    }
  }
  ctx.restore();
}

function drawVoidHazards(ctx, hazards, timeSeconds) {
  if (!Array.isArray(hazards) || hazards.length === 0) {
    return;
  }
  ctx.save();
  for (const h of hazards) {
    if (!h || h.active === false) continue;
    const pulse = 0.85 + 0.15 * Math.sin(timeSeconds * 5 + h.x * 0.05);

    const aura = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.radius * 1.9);
    aura.addColorStop(0, 'rgba(217, 72, 138, 0.65)');
    aura.addColorStop(0.55, 'rgba(157, 107, 255, 0.25)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.radius * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();

    // Rotating jagged void crystal shards
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(timeSeconds * 1.9);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      const r = i % 2 === 0 ? h.radius * pulse : h.radius * 0.55;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = DARK_FANTASY_THEME.voidCrimson;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = DARK_FANTASY_THEME.crystalAmethyst;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawVoidGravityBody(ctx, body, hazardCollision) {
  if (!body || body.active === false) {
    return;
  }
  const hit = Boolean(hazardCollision?.collided);
  ctx.save();

  const aura = ctx.createRadialGradient(body.x, body.y, 2, body.x, body.y, body.radius * 2.2);
  aura.addColorStop(0, hit ? 'rgba(255, 95, 135, 0.9)' : 'rgba(77, 226, 255, 0.78)');
  aura.addColorStop(1, 'rgba(157, 107, 255, 0)');
  ctx.beginPath();
  ctx.arc(body.x, body.y, body.radius * 2.2, 0, Math.PI * 2);
  ctx.fillStyle = aura;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
  ctx.fillStyle = hit ? DARK_FANTASY_THEME.voidCrimson : DARK_FANTASY_THEME.stoneSlab;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(body.x, body.y, body.radius * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = DARK_FANTASY_THEME.runeCore;
  ctx.fill();

  ctx.restore();
}

function drawEternalSealMechanism(ctx, master, timeSeconds) {
  if (!master || !master.active) {
    return;
  }
  ctx.save();
  if (master.requiredZone) {
    const z = master.requiredZone;
    const seated = Boolean(master.conditions?.counterweightSeated);
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fillStyle = seated ? 'rgba(77, 226, 255, 0.2)' : 'rgba(157, 107, 255, 0.1)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = seated ? DARK_FANTASY_THEME.arcaneBlue : DARK_FANTASY_THEME.arcaneViolet;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const pulse = 0.88 + 0.12 * Math.sin(timeSeconds * 3);
  ctx.beginPath();
  ctx.arc(master.x, master.y, 18 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 15, 24, 0.85)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = master.activated
    ? DARK_FANTASY_THEME.arcaneBlue
    : DARK_FANTASY_THEME.arcaneViolet;
  ctx.stroke();

  ctx.font = '600 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK_FANTASY_THEME.silverText;
  ctx.fillText(
    `${master.label ?? 'ETERNAL SEAL'} (${master.metCount ?? 0}/${master.totalCount ?? 4})`,
    master.x,
    master.y + 28
  );
  ctx.restore();
}

function drawSecretGravityCompass(ctx, scene, state) {
  const { cx, cy, innerRadius } = scene;
  const gravity = getGravityState(state);
  const compX = cx - innerRadius * 0.72;
  const compY = cy + innerRadius * 0.68;
  const compR = 19;

  ctx.save();
  ctx.beginPath();
  ctx.arc(compX, compY, compR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 15, 24, 0.88)';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneViolet;
  ctx.stroke();

  const angle = Math.atan2(gravity.vector.y, gravity.vector.x);
  ctx.beginPath();
  ctx.moveTo(compX, compY);
  ctx.lineTo(compX + Math.cos(angle) * (compR - 5), compY + Math.sin(angle) * (compR - 5));
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.stroke();

  ctx.font = '600 9px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK_FANTASY_THEME.mutedSilver;
  ctx.fillText(gravity.name, compX, compY + compR + 9);
  ctx.restore();
}

function drawSecretCornerLabels(ctx, scene, levelConfig) {
  if (!levelConfig) {
    return;
  }
  const { width } = scene;
  ctx.save();
  ctx.textBaseline = 'middle';

  ctx.textAlign = 'left';
  ctx.fillStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.font = '600 14px Georgia, serif';
  ctx.fillText(
    `SECRET CHAMBER ${levelConfig.id}: ${levelConfig.name.toUpperCase()}`,
    36,
    30
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = DARK_FANTASY_THEME.crystalAmethyst;
  ctx.font = '600 12px Georgia, serif';
  ctx.fillText(
    `TIER: ${(levelConfig.difficulty ?? 'Arcane').toUpperCase()}`,
    width - 36,
    30
  );
  ctx.restore();
}

function drawSecretInputFeedback(ctx, inputFeedback) {
  const mouse = inputFeedback?.mouse;
  if (!mouse) {
    return;
  }
  ctx.save();

  if (mouse.lastClick && typeof inputFeedback.nowMs === 'number') {
    const ageMs = inputFeedback.nowMs - mouse.lastClick.timestamp;
    if (ageMs >= 0 && ageMs < 450) {
      const progress = ageMs / 450;
      ctx.beginPath();
      ctx.arc(mouse.lastClick.x, mouse.lastClick.y, 8 + progress * 22, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(77, 226, 255, ${((1 - progress) * 0.78).toFixed(3)})`;
      ctx.stroke();
    }
  }

  if (mouse.inside) {
    const r = 11;
    ctx.strokeStyle = 'rgba(157, 107, 255, 0.78)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSecretPauseOverlay(ctx, scene, state) {
  if (state?.status !== 'paused') {
    return;
  }
  const { cx, cy, innerRadius } = scene;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius + 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 8, 13, 0.72)';
  ctx.fill();

  const boxW = Math.min(280, innerRadius * 1.25);
  const boxH = 74;
  ctx.fillStyle = 'rgba(13, 15, 24, 0.94)';
  ctx.fillRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
  ctx.lineWidth = 2;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText('CHAMBER SEALED · PAUSED', cx, cy - 10);

  ctx.fillStyle = DARK_FANTASY_THEME.silverText;
  ctx.font = '12px Georgia, serif';
  ctx.fillText('Press Esc or Click Resume', cx, cy + 16);
  ctx.restore();
}

function drawSecretCompletionOverlay(ctx, scene, state, timeSeconds, completionFeedback, levelConfig) {
  if (state?.status !== 'completed') {
    return;
  }
  const { cx, cy, innerRadius } = scene;
  const isFinalChamber = (levelConfig?.id ?? state.currentLevel ?? 1) >= 5;
  const pulse = 0.9 + 0.1 * Math.sin(timeSeconds * 4);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerRadius - 4, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = `rgba(77, 226, 255, ${(0.58 * pulse).toFixed(3)})`;
  ctx.stroke();

  const boxW = Math.min(350, innerRadius * 1.52);
  const boxH = 88;
  const boxX = cx - boxW / 2;
  const boxY = cy - boxH / 2 - 14;

  ctx.fillStyle = 'rgba(10, 12, 20, 0.92)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = DARK_FANTASY_THEME.arcaneViolet;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK_FANTASY_THEME.arcaneBlue;
  ctx.font = '600 17px Georgia, serif';
  ctx.fillText(
    isFinalChamber ? 'SECRET CHAMBERS COMPLETED!' : 'CHAMBER AWAKENED!',
    cx,
    boxY + 26
  );

  ctx.fillStyle = DARK_FANTASY_THEME.silverText;
  ctx.font = '11px Georgia, serif';
  ctx.fillText(
    isFinalChamber
      ? 'THE ETERNAL SANCTUM UNSEALED'
      : `CHAMBER ${levelConfig?.id ?? 1} · ${(levelConfig?.name ?? '').toUpperCase()}`,
    cx,
    boxY + 48
  );

  ctx.fillStyle = DARK_FANTASY_THEME.mutedSilver;
  ctx.font = '11px Georgia, serif';
  ctx.fillText(
    isFinalChamber ? 'Return to Menu or Replay Any Secret Chamber' : 'Press R to Replay or Continue',
    cx,
    boxY + 68
  );

  ctx.restore();
}

function drawSecretCelebrationEffects(ctx, scene, celebration, width, height) {
  if (!celebration || !celebration.active || typeof ctx?.save !== 'function') {
    return;
  }
  const viewCx = scene?.viewCx ?? scene?.cx ?? width * 0.5;
  const viewCy = scene?.viewCy ?? scene?.cy ?? height * 0.54;
  const watchRadius = (scene?.innerRadius ?? 220) * (scene?.watchZoom ?? 1);
  const burstAlpha = Math.max(0, Math.min(1, celebration.burstAlpha ?? 0));
  const progress = Math.max(0, Math.min(1, celebration.progress ?? 0));

  ctx.save();
  if (burstAlpha > 0.01 && typeof ctx.createRadialGradient === 'function') {
    const glowRadius = watchRadius * (0.45 + 0.85 * Math.min(1, progress * 2));
    const glow = ctx.createRadialGradient(viewCx, viewCy, 6, viewCx, viewCy, Math.max(18, glowRadius));
    glow.addColorStop(0, `rgba(230, 247, 255, ${(burstAlpha * 0.45).toFixed(3)})`);
    glow.addColorStop(0.5, `rgba(77, 226, 255, ${(burstAlpha * 0.25).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(157, 107, 255, 0)');
    ctx.beginPath();
    ctx.arc(viewCx, viewCy, glowRadius, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }

  const particles = Array.isArray(celebration.particles) ? celebration.particles : [];
  for (const p of particles) {
    if (!p || p.alpha <= 0.01) continue;
    ctx.save();
    if (typeof ctx.globalAlpha === 'number') {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    }
    if (p.kind === 'paper') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawSecretTransitionEffects(ctx, scene, transition) {
  if (!transition || !transition.active || typeof ctx?.save !== 'function') {
    return;
  }
  const cx = scene?.cx ?? 480;
  const cy = scene?.cy ?? 324;
  const innerRadius = scene?.innerRadius ?? 209;
  const progress = Math.max(0, Math.min(1, transition.progress ?? 0));
  const dimAlpha = Math.max(0, Math.min(0.85, transition.dimAlpha ?? 0));
  const flareAlpha = Math.max(0, Math.min(0.9, transition.goldenAlpha ?? 0));

  ctx.save();
  if (dimAlpha > 0.005) {
    ctx.beginPath();
    ctx.arc(cx, cy, innerRadius + 2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(5, 6, 12, ${dimAlpha.toFixed(3)})`;
    ctx.fill();
  }

  if (flareAlpha > 0.01 && typeof ctx.createRadialGradient === 'function') {
    const portalRadius = innerRadius * (0.3 + 0.72 * Math.sin(progress * Math.PI));
    const portalGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(12, portalRadius));
    portalGlow.addColorStop(0, `rgba(230, 247, 255, ${(flareAlpha * 0.9).toFixed(3)})`);
    portalGlow.addColorStop(0.42, `rgba(77, 226, 255, ${(flareAlpha * 0.55).toFixed(3)})`);
    portalGlow.addColorStop(0.78, `rgba(157, 107, 255, ${(flareAlpha * 0.35).toFixed(3)})`);
    portalGlow.addColorStop(1, 'rgba(157, 107, 255, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy, portalRadius, 0, Math.PI * 2);
    ctx.fillStyle = portalGlow;
    ctx.fill();

    // Expanding ancient rune portal ring
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, portalRadius * 0.84), 0, Math.PI * 2);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = `rgba(196, 138, 255, ${(flareAlpha * 0.8).toFixed(3)})`;
    ctx.stroke();
  }
  ctx.restore();
}

function drawSecretRelic(ctx, relic, timeSeconds = 0, options = {}) {
  if (!relic || typeof relic.x !== 'number' || typeof relic.y !== 'number') {
    return;
  }

  const collected = Boolean(options.collected);
  const pulseAgeMs = typeof options.pulseAgeMs === 'number' ? options.pulseAgeMs : -1;
  const rx = relic.x;
  const ry = relic.y;
  const pulse = 0.5 + 0.5 * Math.sin(timeSeconds * 3.1 + (relic.chamberId ?? 1));

  ctx.save();

  if (collected) {
    // Faint dormant pedestal rune once claimed so players know it was found
    ctx.translate(rx, ry);
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(130, 152, 214, 0.28)';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(122, 168, 255, 0.22)';
    ctx.fill();

    if (pulseAgeMs >= 0 && pulseAgeMs < 1500) {
      const t = pulseAgeMs / 1500;
      const burstRadius = 14 + t * 56;
      const alpha = Math.max(0, 1 - t);
      ctx.beginPath();
      ctx.arc(0, 0, burstRadius, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, 3.2 * alpha);
      ctx.strokeStyle = `rgba(125, 243, 255, ${(alpha * 0.85).toFixed(3)})`;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, burstRadius * 0.68, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(0.8, 2.2 * alpha);
      ctx.strokeStyle = `rgba(196, 138, 255, ${(alpha * 0.78).toFixed(3)})`;
      ctx.stroke();

      for (let i = 0; i < 8; i += 1) {
        const ang = (Math.PI * 2 * i) / 8 + t * 1.4;
        const dist = 10 + t * 44;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, Math.max(1.2, 2.6 * alpha), 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0
          ? `rgba(230, 247, 255, ${(alpha * 0.9).toFixed(3)})`
          : `rgba(196, 138, 255, ${(alpha * 0.85).toFixed(3)})`;
        ctx.fill();
      }
    }

    ctx.restore();
    return;
  }

  const floatOffset = Math.sin(timeSeconds * 2.2 + (relic.chamberId ?? 1)) * 2.2;
  ctx.translate(rx, ry + floatOffset);

  const auraRadius = 25 + pulse * 5;
  if (typeof ctx.createRadialGradient === 'function') {
    const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, auraRadius);
    aura.addColorStop(0, `rgba(196, 138, 255, ${(0.34 + pulse * 0.16).toFixed(3)})`);
    aura.addColorStop(0.55, `rgba(77, 226, 255, ${(0.2 + pulse * 0.1).toFixed(3)})`);
    aura.addColorStop(1, 'rgba(77, 226, 255, 0)');
    ctx.beginPath();
    ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();
  }

  // Orbiting arcane sigil ring
  ctx.beginPath();
  ctx.arc(0, 0, 15 + pulse * 1.5, 0, Math.PI * 2);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = `rgba(143, 212, 255, ${(0.42 + pulse * 0.25).toFixed(3)})`;
  ctx.stroke();

  const orbAngle = timeSeconds * 1.4 + (relic.chamberId ?? 1);
  for (let i = 0; i < 3; i += 1) {
    const a = orbAngle + (Math.PI * 2 * i) / 3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 15.5, Math.sin(a) * 15.5, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#d7f4ff';
    ctx.fill();
  }

  // Distinct silhouette per relic
  switch (relic.id) {
    case 'heart-of-the-ancients': {
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, -2);
      ctx.lineTo(5, 8);
      ctx.lineTo(0, 11);
      ctx.lineTo(-5, 8);
      ctx.lineTo(-8, -2);
      ctx.closePath();
      ctx.fillStyle = '#c45cff';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#e6f7ff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 3.2 + pulse * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe29c';
      ctx.fill();
      break;
    }
    case 'shattered-moon-crystal': {
      ctx.rotate(-0.22);
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(6, -1);
      ctx.lineTo(2, 10);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fillStyle = '#6feaff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(8, -7);
      ctx.lineTo(11, -3);
      ctx.lineTo(7, -1);
      ctx.closePath();
      ctx.fillStyle = '#c8f8ff';
      ctx.fill();
      break;
    }
    case 'oracles-lost-eye': {
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-4, -6.5);
      ctx.lineTo(4, -6.5);
      ctx.lineTo(11, 0);
      ctx.lineTo(4, 6.5);
      ctx.lineTo(-4, 6.5);
      ctx.closePath();
      ctx.fillStyle = '#20183a';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#8ef0ff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#b47cff';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.lineTo(1.6, 0);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-1.6, 0);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      break;
    }
    case 'voidbound-sigil': {
      ctx.rotate(timeSeconds * 0.45);
      for (let tri = 0; tri < 2; tri += 1) {
        ctx.save();
        ctx.rotate(tri * Math.PI);
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(8.5, 5);
        ctx.lineTo(-8.5, 5);
        ctx.closePath();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = tri === 0 ? '#a985ff' : '#4de2ff';
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = '#e6f7ff';
      ctx.fill();
      break;
    }
    case 'eternal-flame':
    default: {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(7, 1);
      ctx.lineTo(4.5, 9);
      ctx.lineTo(0, 11);
      ctx.lineTo(-4.5, 9);
      ctx.lineTo(-7, 1);
      ctx.closePath();
      ctx.fillStyle = '#6fe6ff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#e8fbff';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(3.5, 2);
      ctx.lineTo(0, 7);
      ctx.lineTo(-3.5, 2);
      ctx.closePath();
      ctx.fillStyle = '#ffd778';
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export function renderSecretEnvironment(
  ctx,
  width,
  height,
  state,
  timeSeconds = 0,
  scene,
  inputFeedback = null,
  gravityFeedback = null,
  levelConfig = null,
  completionFeedback = null,
  precomputedOptical = null
) {
  drawStaticSecretLayer(ctx, width, height, scene);

  const transition = completionFeedback?.transition ?? null;
  const watchTransformed = applySecretWatchTransform(ctx, scene);

  drawAtmosphericFogAndParticles(ctx, scene, timeSeconds);

  if (levelConfig?.decorativeObjects) {
    drawSecretDecorations(ctx, levelConfig.decorativeObjects, timeSeconds);
  }
  if (levelConfig?.masterMechanism) {
    drawEternalSealMechanism(ctx, levelConfig.masterMechanism, timeSeconds);
  }
  if (levelConfig?.obstacles) {
    drawStoneObstacles(ctx, levelConfig.obstacles);
  }

  const activeHazards = state?.hazards?.length ? state.hazards : levelConfig?.hazards ?? [];
  if (activeHazards.length > 0) {
    drawVoidHazards(ctx, activeHazards, timeSeconds);
  }
  if (levelConfig?.gravityBody) {
    drawVoidGravityBody(ctx, levelConfig.gravityBody, completionFeedback?.hazardCollision ?? null);
  }

  let optical = precomputedOptical;
  if (!optical || !optical.trace) {
    const activeReflectors = state?.reflectors?.length
      ? state.reflectors
      : levelConfig?.reflectors ?? [];
    const activeReceivers = state?.receivers?.length
      ? state.receivers
      : levelConfig?.receivers ?? [];
    const activeEscapements = state?.escapements?.length
      ? state.escapements
      : levelConfig?.escapements ?? [];
    const sunSource = levelConfig?.sunSource ?? createSunSource({ x: scene.sunX, y: scene.sunY });
    const trace = traceSunbeam({
      origin: { x: sunSource.x, y: sunSource.y },
      direction: sunSource.direction,
      maxLength: sunSource.maxLength,
      maxReflections: sunSource.maxReflections,
      intensity: sunSource.intensity,
      reflectors: activeReflectors,
      receivers: activeReceivers,
      occluders: getEscapementOccluderSegments(activeEscapements),
      chamberBounds: { cx: scene.cx, cy: scene.cy, radius: scene.innerRadius },
    });
    applyReceiverIllumination(activeReceivers, trace.illuminatedReceiverIds);
    optical = { trace, sunSource, activeReflectors, activeReceivers, activeEscapements };
  }

  const { trace, sunSource, activeReflectors, activeReceivers, activeEscapements } = optical;
  const illuminatedReflectors = new Set();
  for (const pt of trace?.reflectionPoints ?? []) {
    if (pt?.reflectorId) illuminatedReflectors.add(pt.reflectorId);
  }

  drawArcaneSource(ctx, scene, timeSeconds, sunSource);
  drawArcaneBeamTrace(ctx, trace, timeSeconds);
  drawRuneEscapement(ctx, activeEscapements, timeSeconds);

  const selectedReflectorId = inputFeedback?.selectedReflectorId ?? null;
  for (const reflector of activeReflectors) {
    drawArcaneMirror(
      ctx,
      reflector,
      reflector.id === selectedReflectorId,
      illuminatedReflectors.has(reflector.id)
    );
  }
  for (const receiver of activeReceivers) {
    drawAncientDoorReceiver(ctx, receiver, timeSeconds);
  }
  if (levelConfig?.relic) {
    const collectedIds = completionFeedback?.collectedRelicIds;
    const isCollected = Array.isArray(collectedIds)
      ? collectedIds.includes(levelConfig.relic.id)
      : collectedIds instanceof Set
        ? collectedIds.has(levelConfig.relic.id)
        : false;
    const pulse = completionFeedback?.relicPulse ?? null;
    const pulseAgeMs =
      pulse && pulse.relicId === levelConfig.relic.id && typeof completionFeedback?.nowMs === 'number'
        ? completionFeedback.nowMs - pulse.collectedAtMs
        : -1;
    drawSecretRelic(ctx, levelConfig.relic, timeSeconds, {
      collected: isCollected,
      pulseAgeMs,
    });
  }

  drawSecretGravityCompass(ctx, scene, state);
  drawSecretPauseOverlay(ctx, scene, state);
  if (!transition?.active) {
    drawSecretCompletionOverlay(ctx, scene, state, timeSeconds, completionFeedback, levelConfig);
  }
  drawSecretTransitionEffects(ctx, scene, transition);

  if (watchTransformed) {
    ctx.restore();
  }

  drawSecretCelebrationEffects(ctx, scene, completionFeedback?.celebration ?? null, width, height);
  drawSecretCornerLabels(ctx, scene, levelConfig);
  drawSecretInputFeedback(ctx, inputFeedback);

  return trace;
}
