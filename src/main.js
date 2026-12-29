import './styles/theme.css';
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
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseTitle = document.getElementById('btn-pause-title');
  const btnMute = document.getElementById('btn-mute');
  const btnReset = document.getElementById('btn-reset');
  const btnStart = document.getElementById('btn-start');
  const btnReplay = document.getElementById('btn-replay');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnVictoryTitle = document.getElementById('btn-victory-title');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayComplete = document.getElementById('overlay-complete');
  const overlaySummary = document.getElementById('overlay-summary');
  const overlayVictoryStats = document.getElementById('overlay-victory-stats');
  const statRank = document.getElementById('stat-rank');
  const statCleared = document.getElementById('stat-cleared');
  const statMoves = document.getElementById('stat-moves');
  const statTime = document.getElementById('stat-time');

  const formatTime = (sec) => {
    const total = Math.max(0, Math.floor(sec));
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  };

  const numerals = [
    'I',
    'II',
    'III',
    'IV',
    'V',
    'VI',
    'VII',
    'VIII',
    'IX',
    'X',
    'XI',
    'XII',
    'XIII',
    'XIV',
    'XV',
  ];

  const eventBus = new EventBus();
  const canvasManager = new CanvasManager(canvas);
  const renderer = new Renderer();
  const audio = new AudioManager();
  const saveManager = new SaveManager();
  const engine = new GameEngine({ eventBus, levels: LEVELS });

  const renderLevelPills = () => {
    if (!hudLevelPills) return;
    const savedState = saveManager.load();
    hudLevelPills.innerHTML = '';
    LEVELS.forEach((lvl, idx) => {
      const cleared = Boolean(savedState.completedLevels[lvl.id]);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-pill${cleared ? ' is-cleared' : ''}${idx === engine.currentLevelIndex ? ' is-active' : ''}`;
      btn.textContent = numerals[idx] ?? String(idx + 1);
      btn.title = cleared ? `${lvl.title} (Cleared)` : lvl.title;
      btn.addEventListener('click', () => {
        engine.loadLevelByIndex(idx);
        audio.playTick();
      });
      hudLevelPills.appendChild(btn);
    });
  };

  const saved = saveManager.load();
  audio.setMuted(saved.muted);

  const updateMuteLabel = () => {
    if (!btnMute) return;
    btnMute.textContent = audio.muted ? 'Sound: Off' : 'Sound: On';
    btnMute.setAttribute('aria-pressed', String(audio.muted));
  };
  updateMuteLabel();

  const syncScreenChrome = (state) => {
    const onTitle = state === GAME_STATES.TITLE;
    overlayTitle?.classList.toggle('is-hidden', !onTitle);
    hudTop?.classList.toggle('is-concealed', onTitle);
    hudBottom?.classList.toggle('is-concealed', onTitle);
    hudObjectives?.classList.toggle('is-concealed', onTitle);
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

  eventBus.on('audio:tick', () => audio.playTick());
  eventBus.on('audio:springhit', () => audio.playSpringHit());

  eventBus.on('level:loaded', (snapshot) => {
    if (hudTitle) hudTitle.textContent = snapshot.title;
    if (hudHint) hudHint.textContent = snapshot.hint;
    if (overlayComplete) overlayComplete.classList.add('is-hidden');
    if (overlayPause) overlayPause.classList.add('is-hidden');
    overlayVictoryStats?.classList.add('is-hidden');
    btnVictoryTitle?.classList.add('is-hidden');
    lastObjectiveSignature = '';
    renderObjectives(snapshot.objectives);
    renderLevelPills();
    syncScreenChrome(snapshot.state);
  });

  eventBus.on('game:started', (snapshot) => {
    syncScreenChrome(snapshot.state);
  });

  eventBus.on('game:paused', () => {
    overlayPause?.classList.remove('is-hidden');
    audio.playTick();
  });

  eventBus.on('game:resumed', () => {
    overlayPause?.classList.add('is-hidden');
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
    audio.playChime();
    saveManager.recordCompletion(levelId, moves, elapsedTime);
    renderLevelPills();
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
    if (overlayComplete) overlayComplete.classList.remove('is-hidden');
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

  btnStart?.addEventListener('click', () => {
    audio.playTick();
    engine.startGame();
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
