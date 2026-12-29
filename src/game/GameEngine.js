import { GAME_STATES } from '@/core/constants.js';
import { EventBus } from '@/core/EventBus.js';
import { StateMachine } from '@/core/StateMachine.js';
import {
  createObjectiveStates,
  updateObjectiveStates,
  validateLevelCompletion,
} from '@/game/ObjectiveTracker.js';
import { createPlayer, updatePlayer } from '@/game/Player.js';
import { normalizeAngle, pointToSegmentDistance, segmentEndpoints } from '@/math/geometry.js';
import { solveGearTrain, stepGears } from '@/mechanics/GearSystem.js';
import { updateGravityClock } from '@/mechanics/GravityClock.js';
import {
  hasGravity,
  invertGravity,
  updateGravityPads,
  updatePressurePlates,
  updateWeights,
} from '@/mechanics/GravitySystem.js';
import {
  applyHazardHit,
  checkHazardCollisions,
  HAZARD_CONFIG,
  updateHazards,
} from '@/mechanics/HazardSystem.js';
import { updateMainspring } from '@/mechanics/MainspringTension.js';
import {
  instantiateLevel,
  updateGates,
  updatePivotingMirrors,
  updateReceivers,
} from '@/mechanics/Mechanism.js';
import { getGateSegment, RayTracer } from '@/optics/RayTracer.js';

const MIRROR_HIT_RADIUS = 28;
const KEY_ROTATE_STEP = Math.PI / 36; // 5° per keypress
const DETENT_STEP = Math.PI / 12; // 15° watchmaker detent
const DETENT_SNAP_THRESHOLD = 0.032; // ~1.8° magnetic pull

/**
 * Core headless simulation engine for Horology Catoptric.
 * Coordinates optics, gears, gates, gravity, weights, pressure plates,
 * player movement, and strict game-state transitions.
 */
export class GameEngine {
  /**
   * @param {object} [options]
   * @param {EventBus} [options.eventBus]
   * @param {RayTracer} [options.rayTracer]
   * @param {number} [options.totalLevels]
   */
  constructor({ eventBus = new EventBus(), rayTracer = new RayTracer(), levels = [] } = {}) {
    this.eventBus = eventBus;
    this.rayTracer = rayTracer;
    this.levels = levels;
    this.currentLevelIndex = 0;
    this.stateMachine = new StateMachine(GAME_STATES.BOOT, {
      [GAME_STATES.BOOT]: [GAME_STATES.TITLE, GAME_STATES.PLAYING],
      [GAME_STATES.TITLE]: [GAME_STATES.PLAYING],
      [GAME_STATES.PLAYING]: [
        GAME_STATES.PAUSED,
        GAME_STATES.LEVEL_COMPLETE,
        GAME_STATES.VICTORY,
        GAME_STATES.TITLE,
      ],
      [GAME_STATES.PAUSED]: [GAME_STATES.PLAYING, GAME_STATES.TITLE],
      [GAME_STATES.LEVEL_COMPLETE]: [GAME_STATES.PLAYING, GAME_STATES.TITLE, GAME_STATES.VICTORY],
      [GAME_STATES.VICTORY]: [GAME_STATES.PLAYING, GAME_STATES.TITLE],
    });

    this.currentLevelDef = null;
    this.level = null;
    this.player = null;
    this.objectives = [];
    this.alignedOptics = new Set();
    this.interactedOptics = new Set();
    this.keysDown = new Set();
    this.jumpQueued = false;
    this.beams = [];
    this.receiverHits = {};
    this.time = 0;
    this.elapsedTime = 0;
    this.moves = 0;
    this.hoveredMirrorId = null;
    this.selectedMirrorId = null;
    this.draggingMirrorId = null;
    this.dragOffset = 0;
    this.dragStartAngle = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.hazardHits = 0;
    this.hazardClock = 0;
    this._activeWalls = [];

    this._bindEvents();
  }

  _bindEvents() {
    this.eventBus.on('input:pointerdown', (pos) => this.handlePointerDown(pos));
    this.eventBus.on('input:pointermove', (pos) => this.handlePointerMove(pos));
    this.eventBus.on('input:pointerup', () => this.handlePointerUp());
    this.eventBus.on('input:wheel', (payload) => this.handleWheel(payload));
    this.eventBus.on('input:keydown', (payload) => this.handleKeyDown(payload));
    this.eventBus.on('input:keyup', (payload) => this.handleKeyUp(payload));
    this.eventBus.on('input:clear', () => {
      this.keysDown.clear();
      this.jumpQueued = false;
    });
  }

  /**
   * Load and initialize a puzzle level definition.
   * @param {object} levelDef
   * @param {{ showTitle?: boolean }} [options]
   */
  loadLevel(levelDef, { showTitle = false } = {}) {
    this.currentLevelDef = levelDef;
    const foundIdx = this.levels.findIndex((l) => l.id === levelDef.id);
    if (foundIdx >= 0) {
      this.currentLevelIndex = foundIdx;
    }
    this.level = instantiateLevel(levelDef);
    this.player = createPlayer(this.level.spawn.x, this.level.spawn.y);
    this.objectives = createObjectiveStates(this.level);
    this.alignedOptics.clear();
    this.interactedOptics.clear();
    this.keysDown.clear();
    this.jumpQueued = false;
    this.moves = 0;
    this.time = 0;
    this.elapsedTime = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.hazardHits = 0;
    this.hazardClock = 0;
    this._activeWalls = [];
    this.hoveredMirrorId = null;
    this.selectedMirrorId = showTitle
      ? null
      : (this._getRotatableOptics()[0]?.id ?? null);
    this.draggingMirrorId = null;

    const targetState = showTitle ? GAME_STATES.TITLE : GAME_STATES.PLAYING;
    if (this.stateMachine.current !== targetState) {
      this.stateMachine.transition(targetState);
    }

    this._retrace();
    this.eventBus.emit('level:loaded', this.getHudSnapshot());
  }

  /**
   * Load a registered campaign chamber by zero-based index.
   * @param {number} index
   * @param {{ showTitle?: boolean }} [options]
   */
  loadLevelByIndex(index, options) {
    if (index < 0 || index >= this.levels.length) return false;
    this.currentLevelIndex = index;
    this.loadLevel(this.levels[index], options);
    return true;
  }

  hasNextLevel() {
    return this.levels.length > 0 && this.currentLevelIndex < this.levels.length - 1;
  }

  /**
   * Advance smoothly to the next chamber (or wrap to chamber 0 if restarting campaign).
   */
  nextLevel() {
    if (this.levels.length === 0) return false;
    const nextIdx = this.hasNextLevel() ? this.currentLevelIndex + 1 : 0;
    return this.loadLevelByIndex(nextIdx);
  }

  startGame() {
    if (!this.level) return;
    if (this.stateMachine.current === GAME_STATES.TITLE) {
      this.selectedMirrorId = this._getRotatableOptics()[0]?.id ?? null;
      this.stateMachine.transition(GAME_STATES.PLAYING);
      this.eventBus.emit('game:started', this.getHudSnapshot());
      this.eventBus.emit('hud:update', this.getHudSnapshot());
    }
  }

  pause() {
    if (this.stateMachine.transition(GAME_STATES.PAUSED)) {
      this.keysDown.clear();
      this.jumpQueued = false;
      this.draggingMirrorId = null;
      this.eventBus.emit('game:paused', this.getHudSnapshot());
    }
  }

  resume() {
    if (this.stateMachine.transition(GAME_STATES.PLAYING)) {
      this.eventBus.emit('game:resumed', this.getHudSnapshot());
    }
  }

  togglePause() {
    if (this.stateMachine.current === GAME_STATES.PLAYING) {
      this.pause();
    } else if (this.stateMachine.current === GAME_STATES.PAUSED) {
      this.resume();
    }
  }

  returnToTitle() {
    if (!this.currentLevelDef) return;
    this.loadLevel(this.currentLevelDef, { showTitle: true });
    this.eventBus.emit('game:returned_title', this.getHudSnapshot());
  }

  resetLevel() {
    if (!this.currentLevelDef) return;
    this.loadLevel(this.currentLevelDef);
  }

  /**
   * Toggle vertical gravity polarity inside gravity-enabled levels.
   */
  toggleGravity() {
    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return null;
    const next = invertGravity(this.level);
    if (next) {
      this.eventBus.emit('gravity:inverted', next);
      this.eventBus.emit('audio:tick');
    }
    return next;
  }

  /**
   * Advance the simulation by a fixed timestep in seconds.
   * Frozen cleanly while PAUSED so timers, player, and physics pause faithfully.
   * @param {number} dt
   */
  update(dt) {
    if (!this.level) return;
    if (this.stateMachine.current === GAME_STATES.PAUSED) return;

    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.time += dt;

    // Advance periodic Gravity Clock (flips/rotates gravity on fair horological beats)
    if (this.stateMachine.current === GAME_STATES.PLAYING && this.level.gravityClock) {
      const clockRes = updateGravityClock(
        this.level.gravityClock,
        this.level,
        this.level.receivers,
        dt
      );
      if (clockRes.shifted) {
        this.shakeTimer = Math.max(this.shakeTimer, HAZARD_CONFIG.SHAKE_DURATION * 0.45);
        this.eventBus.emit('gravity:inverted', clockRes.nextGravity);
        this.eventBus.emit('gravityclock:shift', {
          shiftCount: this.level.gravityClock.shiftCount,
          gravity: clockRes.nextGravity,
        });
        this.eventBus.emit('audio:tick');
      }
    }

    // Advance slipping mainspring tension (surges hazard clock cleanly during slip)
    let hazardSpeed = 1;
    if (this.stateMachine.current === GAME_STATES.PLAYING && this.level.mainspring) {
      const slipState = updateMainspring(
        this.level.mainspring,
        this.level.receivers,
        dt
      );
      hazardSpeed = slipState.speedMultiplier;
      if (slipState.slipped) {
        this.shakeTimer = Math.max(this.shakeTimer, HAZARD_CONFIG.SHAKE_DURATION * 0.7);
        this.eventBus.emit('mainspring:slip', {
          slipCount: this.level.mainspring.slipCount,
        });
        this.eventBus.emit('audio:springhit');
      }
    }
    this.hazardClock += dt * hazardSpeed;

    // Animate moving mainspring hazards even on ambient preview frames
    updateHazards(this.level.hazards, this.hazardClock, {
      receivers: this.level.receivers,
      pressurePlates: this.level.pressurePlates,
    });

    if (this.stateMachine.current === GAME_STATES.PLAYING) {
      this.elapsedTime += dt;

      if (this.player) {
        const moveInput = this.getMoveInput();
        const precisionMode = this.keysDown.has('shift');
        updatePlayer(this.player, moveInput, precisionMode, dt, this.level);
        this.jumpQueued = false;

        if (updateGravityPads(this.level.gravityPads, this.player, this.level, dt)) {
          this.eventBus.emit('gravity:inverted', { ...this.level.gravity });
          this.eventBus.emit('audio:tick');
        }

        // Check fair moving mainspring hazard collisions
        const hit = checkHazardCollisions(this.player, this.level.hazards);
        if (hit) {
          this.hazardHits += 1;
          this.hitstopTimer = HAZARD_CONFIG.HITSTOP_DURATION;
          this.shakeTimer = HAZARD_CONFIG.SHAKE_DURATION;
          const { rewound } = applyHazardHit(this.player, hit.normal, this.level.spawn);
          this.eventBus.emit('hazard:hit', {
            hazardId: hit.hazard.id,
            integrity: this.player.integrity,
            rewound,
          });
          this.eventBus.emit('audio:springhit');
          if (rewound) {
            this.eventBus.emit('hazard:rewind', { spawn: { ...this.level.spawn } });
          }
        }
      }

      // Reuse active walls scratch array (permanent bulkheads + closed shutters)
      this._activeWalls.length = 0;
      for (const w of this.level.walls ?? []) this._activeWalls.push(w);
      for (const gate of this.level.gates ?? []) {
        const seg = getGateSegment(gate);
        if (seg.enabled) {
          this._activeWalls.push({ p1: seg.p1, p2: seg.p2, thickness: 18, enabled: true });
        }
      }

      updateWeights(this.level.weights, this.player, this.level, this._activeWalls, dt);
      const newlyPressed = updatePressurePlates(
        this.level.pressurePlates,
        this.player,
        this.level.weights,
        dt
      );
      for (const plateId of newlyPressed) {
        this.eventBus.emit('plate:activated', { plateId });
        this.eventBus.emit('audio:tick');
      }
    }

    this._retrace();

    const allCharged = updateReceivers(this.level.receivers, this.receiverHits, dt);
    updateGates(this.level.gates, this.level.receivers, dt, this.level.pressurePlates);
    updatePivotingMirrors(
      this.level.mirrors,
      this.level.receivers,
      this.level.pressurePlates,
      dt,
      this.level.gravity
    );

    // Power interlocking gear trains attached to illuminated solar receivers
    /** @type {Record<string, number>} */
    const drivers = {};
    for (const receiver of this.level.receivers) {
      if (receiver.drivesGearId && receiver.charge > 0.05) {
        drivers[receiver.drivesGearId] = 0.25 + receiver.charge * 1.45;
      }
    }
    const { speeds } = solveGearTrain(this.level.gears, drivers);
    stepGears(this.level.gears, speeds, dt);

    if (this.stateMachine.current === GAME_STATES.PLAYING) {
      // Detect newly aligned rotatable optics for rewarding watchmaker detent feedback
      for (const el of this._getRotatableOptics()) {
        if (el.solutionAngle === undefined) continue;
        const delta = Math.abs(normalizeAngle(el.angle - el.solutionAngle));
        const aligned = delta <= 0.055;
        if (aligned && !this.alignedOptics.has(el.id)) {
          this.alignedOptics.add(el.id);
          this.eventBus.emit('mirror:aligned', { id: el.id });
          this.eventBus.emit('audio:tick');
        } else if (!aligned && this.alignedOptics.has(el.id)) {
          this.alignedOptics.delete(el.id);
        }
      }

      const newlyDone = updateObjectiveStates(
        this.objectives,
        this.level,
        this.player,
        this.interactedOptics
      );
      for (const objId of newlyDone) {
        this.eventBus.emit('objective:completed', { id: objId });
        this.eventBus.emit('audio:tick');
      }
    }

    if (allCharged && this.stateMachine.current === GAME_STATES.PLAYING) {
      const validation = validateLevelCompletion(this.objectives, this.level);
      if (validation.valid) {
        const isFinalChamber = this.levels.length > 0 && !this.hasNextLevel();
        const nextState = isFinalChamber ? GAME_STATES.VICTORY : GAME_STATES.LEVEL_COMPLETE;
        this.stateMachine.transition(nextState);
        const payload = {
          levelId: this.level.id,
          levelIndex: this.currentLevelIndex,
          hasNextLevel: this.hasNextLevel(),
          title: this.level.title,
          moves: this.moves,
          elapsedTime: this.elapsedTime,
        };
        this.eventBus.emit('level:complete', payload);
        if (isFinalChamber) {
          this.eventBus.emit('game:victory', payload);
        }
      }
    }

    this.eventBus.emit('hud:update', this.getHudSnapshot());
  }

  /**
   * Directly set a rotatable mirror or splitter angle (in radians).
   * @param {string} elementId
   * @param {number} angle
   */
  setMirrorAngle(elementId, angle) {
    if (!this.level) return false;
    const el = this._getRotatableOptics().find((item) => item.id === elementId);
    if (!el) return false;
    const prev = el.angle;
    el.angle = normalizeAngle(angle);
    this._applyCoupledRotation(el, normalizeAngle(el.angle - prev));
    this.interactedOptics.add(elementId);
    this._retrace();
    return true;
  }

  /**
   * Rotate a rotatable mirror or splitter by delta radians and increment move counter.
   * @param {string} elementId
   * @param {number} delta
   */
  rotateMirror(elementId, delta) {
    if (!this.level) return false;
    const el = this._getRotatableOptics().find((item) => item.id === elementId);
    if (!el) return false;
    el.angle = normalizeAngle(el.angle + delta);
    this._applyCoupledRotation(el, delta);
    this.interactedOptics.add(elementId);
    this.moves += 1;
    this._retrace();
    this.eventBus.emit('mirror:rotated', {
      mirrorId: elementId,
      angle: el.angle,
      moves: this.moves,
    });
    return true;
  }

  /**
   * Propagate angular rotation from a coupled driver optic to its mechanical follower.
   */
  _applyCoupledRotation(sourceEl, delta) {
    if (!sourceEl?.coupledTo || !delta || !this.level) return;
    const follower = [...(this.level.mirrors ?? []), ...(this.level.splitters ?? [])].find(
      (item) => item.id === sourceEl.coupledTo
    );
    if (!follower) return;
    const ratio = sourceEl.couplingRatio ?? 1;
    follower.angle = normalizeAngle(follower.angle + delta * ratio);
  }

  /**
   * Snap an angle subtly to 15° watchmaker detents when close (unless Shift held).
   */
  _applyDetentSnap(angle) {
    if (this.keysDown.has('shift')) return normalizeAngle(angle);
    const snapped = Math.round(angle / DETENT_STEP) * DETENT_STEP;
    if (Math.abs(normalizeAngle(angle - snapped)) <= DETENT_SNAP_THRESHOLD) {
      return normalizeAngle(snapped);
    }
    return normalizeAngle(angle);
  }

  handlePointerDown(pos) {
    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return;
    const mirror = this._findMirrorAt(pos);
    if (mirror) {
      this.selectedMirrorId = mirror.id;
      this.draggingMirrorId = mirror.id;
      this.dragStartAngle = mirror.angle;
      this.dragOffset = Math.atan2(pos.y - mirror.y, pos.x - mirror.x) - mirror.angle;
      this.eventBus.emit('audio:tick');
    }
  }

  handlePointerMove(pos) {
    if (!this.level) return;
    const hovered = this._findMirrorAt(pos);
    this.hoveredMirrorId = hovered?.id ?? null;

    if (this.draggingMirrorId && this.stateMachine.current === GAME_STATES.PLAYING) {
      const el = this._getRotatableOptics().find((m) => m.id === this.draggingMirrorId);
      if (el) {
        const pointerAngle = Math.atan2(pos.y - el.y, pos.x - el.x);
        const targetAngle = this._applyDetentSnap(pointerAngle - this.dragOffset);
        if (Math.abs(normalizeAngle(targetAngle - el.angle)) > 0.005) {
          const delta = normalizeAngle(targetAngle - el.angle);
          el.angle = targetAngle;
          this._applyCoupledRotation(el, delta);
          this.interactedOptics.add(el.id);
          this._retrace();
        }
      }
    }
  }

  handlePointerUp() {
    if (this.draggingMirrorId) {
      const el = this._getRotatableOptics().find((m) => m.id === this.draggingMirrorId);
      const changed = el && Math.abs(normalizeAngle(el.angle - this.dragStartAngle)) > 0.005;
      if (changed) {
        this.moves += 1;
        this.eventBus.emit('mirror:rotated', {
          mirrorId: this.draggingMirrorId,
          angle: el.angle,
          moves: this.moves,
        });
      }
      this.draggingMirrorId = null;
    }
  }

  handleWheel({ deltaY, x, y }) {
    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return;
    const target =
      this._findMirrorAt({ x, y }) ??
      this._getRotatableOptics().find((m) => m.id === this.selectedMirrorId);
    if (!target) return;
    this.selectedMirrorId = target.id;
    const dir = deltaY > 0 ? 1 : -1;
    this.rotateMirror(target.id, dir * (Math.PI / 60));
    this.eventBus.emit('audio:tick');
  }

  /**
   * Compute raw directional movement axis (-1..1) and jump flags from held keys.
   * Supports WASD and Arrow Keys; Space/W/ArrowUp jump in gravity chambers.
   */
  getMoveInput() {
    const left = this.keysDown.has('a') || this.keysDown.has('arrowleft');
    const right = this.keysDown.has('d') || this.keysDown.has('arrowright');
    const up = this.keysDown.has('w') || this.keysDown.has('arrowup');
    const down = this.keysDown.has('s') || this.keysDown.has('arrowdown');
    const jumpHeld = this.keysDown.has(' ') || up;
    return {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
      jumpPressed: this.jumpQueued,
      jumpHeld,
    };
  }

  handleKeyDown({ key, shiftKey }) {
    const normalizedKey = key.toLowerCase();
    const isFresh = !this.keysDown.has(normalizedKey);
    this.keysDown.add(normalizedKey);
    if (shiftKey) this.keysDown.add('shift');

    if (this.stateMachine.current === GAME_STATES.TITLE) {
      if (normalizedKey === 'enter' || normalizedKey === ' ') {
        this.startGame();
        this.eventBus.emit('audio:tick');
      }
      return;
    }

    if (
      this.stateMachine.current === GAME_STATES.LEVEL_COMPLETE ||
      this.stateMachine.current === GAME_STATES.VICTORY
    ) {
      if (normalizedKey === 'enter' || normalizedKey === ' ') {
        this.nextLevel();
        this.eventBus.emit('audio:tick');
      } else if (normalizedKey === 'r') {
        this.resetLevel();
      }
      return;
    }

    if (normalizedKey === 'escape' || normalizedKey === 'p') {
      this.togglePause();
      return;
    }

    if (normalizedKey === 'r') {
      this.resetLevel();
      return;
    }

    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return;

    if (
      isFresh &&
      hasGravity(this.level) &&
      (normalizedKey === ' ' || normalizedKey === 'w' || normalizedKey === 'arrowup')
    ) {
      this.jumpQueued = true;
    }

    if (normalizedKey === 'g' && hasGravity(this.level)) {
      this.toggleGravity();
      return;
    }

    const rotatables = this._getRotatableOptics();
    if (normalizedKey === 'tab' && rotatables.length > 0) {
      const idx = rotatables.findIndex((m) => m.id === this.selectedMirrorId);
      const nextIdx = (idx + 1) % rotatables.length;
      this.selectedMirrorId = rotatables[nextIdx].id;
      this.eventBus.emit('audio:tick');
      return;
    }

    if (normalizedKey === 'q' || normalizedKey === 'e') {
      const targetId = this.player?.nearestMirrorId ?? this.selectedMirrorId;
      if (targetId) {
        this.selectedMirrorId = targetId;
        const step = shiftKey || this.keysDown.has('shift') ? KEY_ROTATE_STEP * 0.25 : KEY_ROTATE_STEP;
        const sign = normalizedKey === 'q' ? -1 : 1;
        this.rotateMirror(targetId, sign * step);
        this.eventBus.emit('audio:tick');
      }
    }
  }

  handleKeyUp({ key }) {
    const normalizedKey = key.toLowerCase();
    this.keysDown.delete(normalizedKey);
  }

  getRenderState() {
    return {
      level: this.level,
      player: this.player,
      objectives: this.objectives,
      beams: this.beams,
      time: this.time,
      shakeIntensity: this.shakeTimer / HAZARD_CONFIG.SHAKE_DURATION,
      hoveredMirrorId: this.hoveredMirrorId,
      selectedMirrorId: this.selectedMirrorId,
      state: this.stateMachine.current,
    };
  }

  getHudSnapshot() {
    const hazardsActive = Boolean(this.level?.hazards?.length > 0);
    return {
      levelId: this.level?.id ?? null,
      levelIndex: this.currentLevelIndex,
      hasNextLevel: this.hasNextLevel(),
      title: this.level?.title ?? '',
      hint: this.level?.hint ?? '',
      moves: this.moves,
      elapsedTime: this.elapsedTime,
      state: this.stateMachine.current,
      gravityActive: hasGravity(this.level),
      gravityDirection: this.level?.gravity ? Math.sign(this.level.gravity.y) : 0,
      gravityClock: this.level?.gravityClock
        ? {
            progress: this.level.gravityClock.progress,
            warning: this.level.gravityClock.warning,
            locked: this.level.gravityClock.locked,
          }
        : null,
      hazardsActive,
      mainspring: this.level?.mainspring
        ? {
            tension: this.level.mainspring.tension,
            slipping: this.level.mainspring.slipping,
            stabilized: this.level.mainspring.stabilized,
            slipCount: this.level.mainspring.slipCount,
          }
        : null,
      integrity: this.player?.integrity ?? HAZARD_CONFIG.MAX_INTEGRITY,
      maxIntegrity: this.player?.maxIntegrity ?? HAZARD_CONFIG.MAX_INTEGRITY,
      hazardHits: this.hazardHits,
      litCount: this.level ? this.level.receivers.filter((r) => r.lit).length : 0,
      receiverCount: this.level?.receivers.length ?? 0,
      objectives: this.objectives.map((o) => ({
        id: o.id,
        label: o.label,
        done: o.done,
        active: o.active,
        progress: o.progress,
      })),
    };
  }

  _retrace() {
    if (!this.level) return;
    for (const relay of this.level.relays ?? []) {
      relay.lit = false;
    }
    const result = this.rayTracer.trace(this.level);
    this.beams = result.segments;
    this.receiverHits = result.receiverHits;
    this.level.hitElementIds = result.hitElementIds ?? [];
  }

  _getRotatableOptics() {
    if (!this.level) return [];
    return [...(this.level.mirrors ?? []), ...(this.level.splitters ?? [])].filter(
      (item) => item.rotatable !== false
    );
  }

  _findMirrorAt(pos) {
    if (!this.level) return null;
    for (const el of this._getRotatableOptics()) {
      const { p1, p2 } = segmentEndpoints(el.x, el.y, el.length, el.angle);
      if (pointToSegmentDistance(pos, p1, p2) <= MIRROR_HIT_RADIUS) {
        return el;
      }
    }
    return null;
  }
}
