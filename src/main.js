import './styles/theme.css';
import './styles/global.css';
import './styles/main.css';

import { AudioManager } from '@/core/AudioManager.js';
import { EventBus } from '@/core/EventBus.js';
import { GameLoop } from '@/core/GameLoop.js';
import { InputManager } from '@/core/InputManager.js';
import { SaveManager } from '@/core/SaveManager.js';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { LEVELS } from '@/levels/index.js';
import { CanvasManager } from '@/rendering/CanvasManager.js';
import { Renderer } from '@/rendering/Renderer.js';

const NUMERALS = [
  'I', 'II', 'III', 'IV', 'V',
  'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV',
];

function formatTime(sec) {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function bootstrap() {
  const canvas = /** @type {HTMLCanvasElement | null} */ (
    document.getElementById('game-canvas')
  );
  if (!canvas) {
    throw new Error('Could not find #game-canvas element.');
  }

  const hudTop = document.getElementById('hud-top');
  const hudBottom = document.getElementById('hud-bottom');
  const hudObjectives = document.getElementById('hud-objectives');
  const hudObjectivesList = document.getElementById('hud-objectives-list');
  const hudTitle = document.getElementById('hud-level-title');
  const hudStatus = document.getElementById('hud-status');
  const hudIntegrity = document.getElementById('hud-integrity');
  const hudGravity = document.getElementById('hud-gravity');
  const hudTimer = document.getElementById('hud-timer');
  const hudMoves = document.getElementById('hud-moves');
  const hudHint = document.getElementById('hud-hint');
  const hudLevelPills = document.getElementById('hud-level-pills');

  const banner = document.getElementById('chamber-banner');
  const bannerEyebrow = document.getElementById('banner-eyebrow');
  const bannerTitle = document.getElementById('banner-title');

  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseChapters = document.getElementById('btn-pause-chapters');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseTitle = document.getElementById('btn-pause-title');
  const btnMute = document.getElementById('btn-mute');
  const btnReset = document.getElementById('btn-reset');
  const btnStart = document.getElementById('btn-start');
  const btnOpenChapters = document.getElementById('btn-open-chapters');
  const btnCloseChapters = document.getElementById('btn-close-chapters');
  const btnReplay = document.getElementById('btn-replay');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnVictoryTitle = document.getElementById('btn-victory-title');

  const overlayTitle = document.getElementById('overlay-title');
  const overlayChapters = document.getElementById('overlay-chapters');
  const chaptersGrid = document.getElementById('chapters-grid');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayComplete = document.getElementById('overlay-complete');
  const overlaySummary = document.getElementById('overlay-summary');
  const overlayVictoryStats = document.getElementById('overlay-victory-stats');
  const titleProgressFill = document.getElementById('title-progress-fill');
  const titleProgressLabel = document.getElementById('title-progress-label');

  const statRank = document.getElementById('stat-rank');
  const statCleared = document.getElementById('stat-cleared');
  const statMoves = document.getElementById('stat-moves');
  const statTime = document.getElementById('stat-time');

  const eventBus = new EventBus();
  const canvasManager = new CanvasManager(canvas);
  const renderer = new Renderer();
  const audio = new AudioManager();
  const saveManager = new SaveManager();
  const engine = new GameEngine({ eventBus, levels: LEVELS });

  const saved = saveManager.load();
  audio.setMuted(saved.muted);

  const updateMuteLabel = () => {
    if (!btnMute) return;
    btnMute.textContent = audio.muted ? '🔇' : '🔊';
    btnMute.setAttribute('aria-pressed', String(audio.muted));
    btnMute.title = audio.muted ? 'Unmute sound' : 'Mute sound';
  };
  updateMuteLabel();

  const updateTitleProgress = () => {
    const summary = saveManager.getCampaignSummary(LEVELS.length);
    const pct = summary.total > 0 ? (summary.cleared / summary.total) * 100 : 0;
    if (titleProgressFill) titleProgressFill.style.width = `${pct}%`;
    if (titleProgressLabel) {
      titleProgressLabel.textContent = `${summary.cleared} / ${summary.total} Chambers Restored · ${summary.rank}`;
    }
  };

  const renderLevelPills = () => {
    if (!hudLevelPills) return;
    const savedState = saveManager.load();
    hudLevelPills.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const cleared = Boolean(savedState.completedLevels[lvl.id]);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-pill${cleared ? ' is-cleared' : ''}${idx === engine.currentLevelIndex ? ' is-active' : ''}`;
      btn.textContent = NUMERALS[idx] ?? String(idx + 1);
      btn.title = cleared ? `${lvl.title} (Cleared)` : lvl.title;
      btn.addEventListener('click', () => {
        engine.loadLevelByIndex(idx);
        audio.playTick();
      });
      hudLevelPills.appendChild(btn);
    });
  };

  const renderChaptersModal = () => {
    if (!chaptersGrid) return;
    const savedState = saveManager.load();
    chaptersGrid.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const record = savedState.completedLevels[lvl.id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `chapter-card${record ? ' is-cleared' : ''}${idx === engine.currentLevelIndex ? ' is-current' : ''}`;

      const top = document.createElement('div');
      top.className = 'chapter-top';
      const num = document.createElement('span');
      num.textContent = NUMERALS[idx] ?? String(idx + 1);
      const badge = document.createElement('span');
      badge.textContent = record ? '✓' : '◇';
      top.append(num, badge);

      const name = document.createElement('strong');
      name.className = 'chapter-name';
      name.textContent = lvl.title.replace(/^[IVX]+\.\s*/, '');

      const meta = document.createElement('span');
      meta.className = 'chapter-meta';
      meta.textContent = record
        ? `Best: ${record.bestMoves} · ${formatTime(record.bestTime ?? 0)}`
        : (lvl.subtitle ?? 'Unexplored');

      card.append(top, name, meta);
      card.addEventListener('click', () => {
        overlayChapters?.classList.add('is-hidden');
        engine.loadLevelByIndex(idx);
        audio.playTick();
      });
      chaptersGrid.appendChild(card);
    });
  };

  const showChamberBanner = (title, subtitle) => {
    if (!banner) return;
    if (bannerEyebrow) bannerEyebrow.textContent = subtitle || 'Antique Mechanism';
    if (bannerTitle) bannerTitle.textContent = title;
    banner.classList.remove('is-hidden');
    // Force clean CSS animation restart across rapid chamber switches
    void banner.offsetWidth;
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
  };

  const syncScreenChrome = (state) => {
    const onTitle = state === GAME_STATES.TITLE;
    overlayTitle?.classList.toggle('is-hidden', !onTitle);
    hudTop?.classList.toggle('is-concealed', onTitle);
    hudBottom?.classList.toggle('is-concealed', onTitle);
    hudObjectives?.classList.toggle('is-concealed', onTitle);
    if (onTitle) {
      updateTitleProgress();
    }
  };

  let lastObjectiveSignature = '';
  const renderObjectives = (objectives) => {
    if (!hudObjectivesList) return;
    const signature = (objectives ?? [])
      .map((o) => `${o.id}:${o.done ? 1 : 0}:${o.active ? 1 : 0}`)
      .join('|');
    if (signature === lastObjectiveSignature) return;
    lastObjectiveSignature = signature;

    hudObjectivesList.innerHTML = '';
    for (const obj of objectives ?? []) {
      const li = document.createElement('li');
      li.className = `objective-item${obj.done ? ' is-done' : obj.active ? ' is-active' : ''}`;
      li.title = obj.label;
      const span = document.createElement('span');
      span.className = 'objective-label';
      span.textContent = obj.label;
      li.appendChild(span);
      hudObjectivesList.appendChild(li);
    }
  };

  const input = new InputManager(
    canvas,
    (x, y) => canvasManager.clientToWorld(x, y),
    eventBus
  );

  canvasManager.attach();
  input.attach();

  // Audio + VFX event wiring
  eventBus.on('audio:tick', () => audio.playTick());
  eventBus.on('audio:springhit', () => audio.playSpringHit());

  eventBus.on('mirror:aligned', ({ id }) => {
    audio.playDetent();
    const el = [...(engine.level?.mirrors ?? []), ...(engine.level?.splitters ?? [])].find(
      (item) => item.id === id
    );
    if (el) {
      renderer.particles.emitRing(el.x, el.y, { color: '#ffdf80', startRadius: 18, endRadius: 72 });
      renderer.particles.emitBurst(el.x, el.y, { count: 12, color: '#fff3c4', speedMax: 120 });
    }
  });

  eventBus.on('objective:completed', () => {
    audio.playObjectiveComplete();
    if (engine.player) {
      renderer.particles.emitBurst(engine.player.x, engine.player.y, {
        count: 10,
        color: '#ffdf80',
        speedMax: 95,
      });
    }
  });

  eventBus.on('plate:activated', ({ plateId }) => {
    audio.playPlatePress();
    const plate = engine.level?.pressurePlates?.find((p) => p.id === plateId);
    if (plate) {
      renderer.particles.emitRing(plate.x, plate.y, { color: '#ffcb57', startRadius: 14, endRadius: 78 });
    }
  });

  eventBus.on('gravity:inverted', (vec) => {
    audio.playGravityShift(vec?.y ?? -1);
    if (engine.player) {
      renderer.particles.emitRing(engine.player.x, engine.player.y, {
        color: '#69c8ff',
        startRadius: 16,
        endRadius: 96,
      });
      renderer.particles.emitBurst(engine.player.x, engine.player.y, {
        count: 14,
        color: '#9be0ff',
        speedMax: 150,
      });
    }
  });

  eventBus.on('hazard:hit', () => {
    if (engine.player) {
      renderer.particles.emitBurst(engine.player.x, engine.player.y, {
        count: 16,
        color: '#ff7a4a',
        speedMax: 210,
        life: 0.55,
      });
    }
  });

  eventBus.on('mainspring:slip', () => {
    audio.playSlip();
    renderer.particles.emitBurst(1196, 602, { count: 12, color: '#ff8a52', speedMax: 130 });
  });

  eventBus.on('level:loaded', (snapshot) => {
    if (hudTitle) hudTitle.textContent = snapshot.title;
    if (hudHint) hudHint.textContent = snapshot.hint;
    overlayComplete?.classList.add('is-hidden');
    overlayPause?.classList.add('is-hidden');
    overlayChapters?.classList.add('is-hidden');
    overlayVictoryStats?.classList.add('is-hidden');
    btnVictoryTitle?.classList.add('is-hidden');
    renderer.particles.clear();
    lastObjectiveSignature = '';
    renderObjectives(snapshot.objectives);
    renderLevelPills();
    updateTitleProgress();
    syncScreenChrome(snapshot.state);
    if (snapshot.state === GAME_STATES.PLAYING) {
      showChamberBanner(snapshot.title, engine.level?.subtitle);
    }
  });

  eventBus.on('game:started', (snapshot) => {
    syncScreenChrome(snapshot.state);
    showChamberBanner(snapshot.title, engine.level?.subtitle);
  });

  eventBus.on('game:paused', () => {
    overlayPause?.classList.remove('is-hidden');
    audio.playTick();
  });

  eventBus.on('game:resumed', () => {
    overlayPause?.classList.add('is-hidden');
    overlayChapters?.classList.add('is-hidden');
    audio.playTick();
  });

  eventBus.on('hud:update', (snapshot) => {
    if (hudMoves) hudMoves.textContent = `Moves: ${snapshot.moves}`;
    if (hudTimer) hudTimer.textContent = formatTime(snapshot.elapsedTime);
    if (hudGravity) {
      hudGravity.classList.toggle('is-hidden', !snapshot.gravityActive);
      hudGravity.textContent = snapshot.gravityDirection < 0 ? 'Grav ↑' : 'Grav ↓';
    }
    if (hudIntegrity) {
      hudIntegrity.classList.toggle('is-hidden', !snapshot.hazardsActive);
      if (snapshot.hazardsActive) {
        const filled = '✦'.repeat(Math.max(0, snapshot.integrity));
        const empty = '✧'.repeat(Math.max(0, snapshot.maxIntegrity - snapshot.integrity));
        hudIntegrity.textContent = filled + empty;
      }
    }
    if (hudStatus) {
      const solved =
        snapshot.state === GAME_STATES.LEVEL_COMPLETE ||
        snapshot.state === GAME_STATES.VICTORY;
      const aligning =
        snapshot.litCount > 0 ? `${snapshot.litCount}/${snapshot.receiverCount} Lit` : 'Aligning';
      hudStatus.textContent = solved ? 'Unlocked' : aligning;
      hudStatus.classList.toggle('is-solved', solved);
    }
    renderObjectives(snapshot.objectives);
    canvas.style.cursor =
      snapshot.state === GAME_STATES.PLAYING && engine.hoveredMirrorId ? 'grab' : 'default';
  });

  eventBus.on('level:complete', ({ levelId, title, moves, elapsedTime, hasNextLevel }) => {
    if (hasNextLevel) {
      audio.playChime();
    } else {
      audio.playVictoryFanfare();
    }

    for (const r of engine.level?.receivers ?? []) {
      renderer.particles.emitRing(r.x, r.y, {
        color: r.requiredColor ?? '#ffdf80',
        startRadius: r.radius,
        endRadius: r.radius + 95,
        life: 0.85,
      });
      renderer.particles.emitBurst(r.x, r.y, {
        count: 24,
        color: r.requiredColor ?? '#ffdf80',
        speedMax: 210,
        life: 0.9,
      });
    }

    saveManager.recordCompletion(levelId, moves, elapsedTime);
    renderLevelPills();
    updateTitleProgress();
    const summary = saveManager.getCampaignSummary(LEVELS.length);
    const eyebrow = overlayComplete?.querySelector('.overlay-eyebrow');
    const heading = overlayComplete?.querySelector('.overlay-title');
    if (eyebrow) {
      eyebrow.textContent = hasNextLevel ? 'Mechanism Engaged' : 'The Great Watch Lives Again';
    }
    if (heading) {
      heading.textContent = hasNextLevel ? 'Chamber Unlocked' : 'Chronometer Awakened';
    }
    if (btnNextLevel) {
      btnNextLevel.textContent = hasNextLevel ? 'Next Chamber' : 'Replay Campaign';
    }
    overlayVictoryStats?.classList.toggle('is-hidden', hasNextLevel);
    btnVictoryTitle?.classList.toggle('is-hidden', hasNextLevel);
    if (!hasNextLevel) {
      if (statRank) statRank.textContent = summary.rank;
      if (statCleared) statCleared.textContent = `${summary.cleared} / ${summary.total}`;
      if (statMoves) statMoves.textContent = String(summary.totalMoves);
      if (statTime) statTime.textContent = formatTime(summary.totalTime);
      if (overlaySummary) {
        overlaySummary.textContent =
          'Every golden sunbeam, brass gear, and escapement beats in eternal harmony.';
      }
    } else if (overlaySummary) {
      overlaySummary.textContent = `${title} unlocked in ${moves} ${moves === 1 ? 'adjustment' : 'adjustments'} · ${formatTime(elapsedTime)}.`;
    }
    overlayComplete?.classList.remove('is-hidden');
  });

  // UI Controls
  btnStart?.addEventListener('click', () => {
    audio.playTick();
    engine.startGame();
  });

  btnOpenChapters?.addEventListener('click', () => {
    audio.playTick();
    renderChaptersModal();
    overlayChapters?.classList.remove('is-hidden');
  });

  btnPauseChapters?.addEventListener('click', () => {
    audio.playTick();
    overlayPause?.classList.add('is-hidden');
    renderChaptersModal();
    overlayChapters?.classList.remove('is-hidden');
  });

  btnCloseChapters?.addEventListener('click', () => {
    audio.playTick();
    overlayChapters?.classList.add('is-hidden');
    if (engine.stateMachine.current === GAME_STATES.PAUSED) {
      overlayPause?.classList.remove('is-hidden');
    }
  });

  btnVictoryTitle?.addEventListener('click', () => {
    engine.returnToTitle();
    audio.playTick();
  });

  btnPause?.addEventListener('click', () => engine.togglePause());
  btnResume?.addEventListener('click', () => engine.resume());
  btnPauseRestart?.addEventListener('click', () => {
    engine.resetLevel();
    audio.playTick();
  });
  btnPauseTitle?.addEventListener('click', () => {
    engine.returnToTitle();
    audio.playTick();
  });

  btnMute?.addEventListener('click', () => {
    const muted = audio.toggleMute();
    const state = saveManager.load();
    saveManager.save({ ...state, muted });
    updateMuteLabel();
  });

  btnReset?.addEventListener('click', () => {
    engine.resetLevel();
    audio.playTick();
  });

  btnReplay?.addEventListener('click', () => {
    engine.resetLevel();
    audio.playTick();
  });

  btnNextLevel?.addEventListener('click', () => {
    engine.nextLevel();
    audio.playTick();
  });

  engine.loadLevelByIndex(0, { showTitle: true });

  const loop = new GameLoop({
    onUpdate: (dt) => engine.update(dt),
    onRender: () => {
      const ctx = canvasManager.beginFrame();
      renderer.render(ctx, engine.getRenderState());
    },
  });

  loop.start();

  window.addEventListener('beforeunload', () => {
    loop.stop();
    input.detach();
    canvasManager.detach();
  });
}

bootstrap();
