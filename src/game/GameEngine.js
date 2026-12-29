import { GAME_STATES } from '@/core/constants.js';
import { EventBus } from '@/core/EventBus.js';
import { StateMachine } from '@/core/StateMachine.js';
import { createPlayer, updatePlayer } from '@/game/Player.js';
import { normalizeAngle, pointToSegmentDistance, segmentEndpoints } from '@/math/geometry.js';
import { solveGearTrain, stepGears } from '@/mechanics/GearSystem.js';
import { instantiateLevel, updateGates, updateReceivers } from '@/mechanics/Mechanism.js';
import { RayTracer } from '@/optics/RayTracer.js';

const MIRROR_HIT_RADIUS = 28;
const KEY_ROTATE_STEP = Math.PI / 36; // 5° per keypress

/**
 * Core headless simulation engine for Horology Catoptric.
 * Completely independent of DOM / Canvas so it can run deterministically in Node tests.
 */
export class GameEngine {
  /**
   * @param {object} [options]
   * @param {EventBus} [options.eventBus]
   * @param {RayTracer} [options.rayTracer]
   */
  constructor({ eventBus = new EventBus(), rayTracer = new RayTracer() } = {}) {
    this.eventBus = eventBus;
    this.rayTracer = rayTracer;
    this.stateMachine = new StateMachine(GAME_STATES.BOOT, {
      [GAME_STATES.BOOT]: [GAME_STATES.TITLE, GAME_STATES.PLAYING],
      [GAME_STATES.TITLE]: [GAME_STATES.PLAYING],
      [GAME_STATES.PLAYING]: [GAME_STATES.PAUSED, GAME_STATES.LEVEL_COMPLETE, GAME_STATES.TITLE],
      [GAME_STATES.PAUSED]: [GAME_STATES.PLAYING, GAME_STATES.TITLE],
      [GAME_STATES.LEVEL_COMPLETE]: [GAME_STATES.PLAYING, GAME_STATES.TITLE],
    });

    this.currentLevelDef = null;
    this.level = null;
    this.player = null;
    this.keysDown = new Set();
    this.beams = [];
    this.receiverHits = {};
    this.time = 0;
    this.moves = 0;
    this.hoveredMirrorId = null;
    this.selectedMirrorId = null;
    this.draggingMirrorId = null;
    this.dragOffset = 0;

    this._bindEvents();
  }

  _bindEvents() {
    this.eventBus.on('input:pointerdown', (pos) => this.handlePointerDown(pos));
    this.eventBus.on('input:pointermove', (pos) => this.handlePointerMove(pos));
    this.eventBus.on('input:pointerup', () => this.handlePointerUp());
    this.eventBus.on('input:wheel', (payload) => this.handleWheel(payload));
    this.eventBus.on('input:keydown', (payload) => this.handleKeyDown(payload));
    this.eventBus.on('input:keyup', (payload) => this.handleKeyUp(payload));
    this.eventBus.on('input:clear', () => this.keysDown.clear());
  }

  /**
   * Load and initialize a puzzle level definition.
   * @param {object} levelDef
   * @param {{ showTitle?: boolean }} [options]
   */
  loadLevel(levelDef, { showTitle = false } = {}) {
    this.currentLevelDef = levelDef;
    this.level = instantiateLevel(levelDef);
    this.player = createPlayer(this.level.spawn.x, this.level.spawn.y);
    this.keysDown.clear();
    this.moves = 0;
    this.time = 0;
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
   * Begin gameplay from the live main title screen.
   */
  startGame() {
    if (!this.level) return;
    if (this.stateMachine.current === GAME_STATES.TITLE) {
      this.selectedMirrorId = this._getRotatableOptics()[0]?.id ?? null;
      this.stateMachine.transition(GAME_STATES.PLAYING);
      this.eventBus.emit('game:started', this.getHudSnapshot());
      this.eventBus.emit('hud:update', this.getHudSnapshot());
    }
  }

  resetLevel() {
    if (!this.currentLevelDef) return;
    this.loadLevel(this.currentLevelDef);
  }

  /**
   * Advance the simulation by a fixed timestep in seconds.
   * @param {number} dt
   */
  update(dt) {
    if (!this.level) return;
    this.time += dt;

    if (this.player && this.stateMachine.current === GAME_STATES.PLAYING) {
      const moveInput = this.getMoveInput();
      const precisionMode = this.keysDown.has('shift');
      updatePlayer(this.player, moveInput, precisionMode, dt, this.level);
    }

    this._retrace();

    const allCharged = updateReceivers(this.level.receivers, this.receiverHits, dt);
    updateGates(this.level.gates, this.level.receivers, dt);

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

    if (
      allCharged &&
      this.stateMachine.current === GAME_STATES.PLAYING
    ) {
      this.stateMachine.transition(GAME_STATES.LEVEL_COMPLETE);
      this.eventBus.emit('level:complete', {
        levelId: this.level.id,
        title: this.level.title,
        moves: this.moves,
      });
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
    el.angle = normalizeAngle(angle);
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
    this.moves += 1;
    this._retrace();
    this.eventBus.emit('mirror:rotated', { mirrorId: elementId, angle: el.angle, moves: this.moves });
    return true;
  }

  handlePointerDown(pos) {
    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return;
    const mirror = this._findMirrorAt(pos);
    if (mirror) {
      this.selectedMirrorId = mirror.id;
      this.draggingMirrorId = mirror.id;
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
        const targetAngle = normalizeAngle(pointerAngle - this.dragOffset);
        if (Math.abs(normalizeAngle(targetAngle - el.angle)) > 0.005) {
          el.angle = targetAngle;
          this._retrace();
        }
      }
    }
  }

  handlePointerUp() {
    if (this.draggingMirrorId) {
      this.moves += 1;
      this.eventBus.emit('mirror:rotated', {
        mirrorId: this.draggingMirrorId,
        moves: this.moves,
      });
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
   * Compute raw directional movement axis (-1..1) from currently held keyboard keys.
   * Supports both WASD and Arrow Keys.
   */
  getMoveInput() {
    const left = this.keysDown.has('a') || this.keysDown.has('arrowleft');
    const right = this.keysDown.has('d') || this.keysDown.has('arrowright');
    const up = this.keysDown.has('w') || this.keysDown.has('arrowup');
    const down = this.keysDown.has('s') || this.keysDown.has('arrowdown');
    return {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
    };
  }

  handleKeyDown({ key, shiftKey }) {
    const normalizedKey = key.toLowerCase();
    this.keysDown.add(normalizedKey);
    if (shiftKey) this.keysDown.add('shift');

    if (this.stateMachine.current === GAME_STATES.TITLE) {
      if (normalizedKey === 'enter' || normalizedKey === ' ') {
        this.startGame();
        this.eventBus.emit('audio:tick');
      }
      return;
    }
    if (normalizedKey === 'r') {
      this.resetLevel();
      return;
    }
    if (!this.level || this.stateMachine.current !== GAME_STATES.PLAYING) return;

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
      beams: this.beams,
      time: this.time,
      hoveredMirrorId: this.hoveredMirrorId,
      selectedMirrorId: this.selectedMirrorId,
      state: this.stateMachine.current,
    };
  }

  getHudSnapshot() {
    return {
      levelId: this.level?.id ?? null,
      title: this.level?.title ?? '',
      hint: this.level?.hint ?? '',
      moves: this.moves,
      state: this.stateMachine.current,
      litCount: this.level ? this.level.receivers.filter((r) => r.lit).length : 0,
      receiverCount: this.level?.receivers.length ?? 0,
    };
  }

  _retrace() {
    if (!this.level) return;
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
