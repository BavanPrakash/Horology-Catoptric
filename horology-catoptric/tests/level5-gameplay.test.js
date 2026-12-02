import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initGame } from '../game.js';
import { updateMainspringHazards } from '../src/hazards/mainspring.js';
import { createMasterMechanism, evaluateMasterMechanism, resetMasterMechanism } from '../src/mechanisms/master-mechanism.js';
import { PROGRESSION_STORAGE_KEY, createProgressionManager } from '../src/progression.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

function createUnlockedLevel5Progression(storage = null) {
  const progression = createProgressionManager({ storage });
  for (let i = 1; i <= 4; i += 1) {
    progression.completeLevel(i);
  }
  return progression;
}

function createHarness() {
  const targetListeners = new Map();
  let targetAddCount = 0;
  const target = {
    addEventListener(type, fn) {
      targetAddCount += 1;
      if (!targetListeners.has(type)) targetListeners.set(type, new Set());
      targetListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      targetListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(targetListeners.get(type) ?? [])]) {
        fn({ preventDefault() {}, ...event });
      }
    },
    get addCount() {
      return targetAddCount;
    },
  };

  const canvasListeners = new Map();
  let canvasAddCount = 0;
  const gradientStub = { addColorStop: () => {} };
  const calls = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    lineCap: '',
    lineJoin: '',
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    strokeRect: (...args) => calls.push(['strokeRect', ...args]),
    beginPath: () => calls.push(['beginPath']),
    closePath: () => calls.push(['closePath']),
    moveTo: (...args) => calls.push(['moveTo', ...args]),
    lineTo: (...args) => calls.push(['lineTo', ...args]),
    quadraticCurveTo: (...args) => calls.push(['quadraticCurveTo', ...args]),
    arc: (...args) => calls.push(['arc', ...args]),
    stroke: () => calls.push(['stroke']),
    fill: () => calls.push(['fill']),
    fillText: (...args) => calls.push(['fillText', ...args]),
    setLineDash: () => {},
    translate: () => {},
    rotate: () => {},
    save: () => {},
    restore: () => {},
    createRadialGradient: () => gradientStub,
    createLinearGradient: () => gradientStub,
  };

  const canvas = {
    width: 960,
    height: 600,
    getContext: (type) => (type === '2d' ? ctx : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    addEventListener(type, fn) {
      canvasAddCount += 1;
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      canvasListeners.get(type)?.delete(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of [...(canvasListeners.get(type) ?? [])]) {
        fn(event);
      }
    },
    get addCount() {
      return canvasAddCount;
    },
  };

  return { target, canvas, calls };
}

function clickCanvas(target, canvas, x, y) {
  canvas.dispatch('mousedown', { button: 0, clientX: x, clientY: y });
  target.dispatch('mouseup', { button: 0 });
}

function pressKey(target, code, key = code) {
  target.dispatch('keydown', { code, key, repeat: false });
  target.dispatch('keyup', { code, key });
}

function selectAndRotate(target, canvas, reflector, code, steps) {
  clickCanvas(target, canvas, reflector.x, reflector.y);
  const key = code === 'KeyE' ? 'e' : 'q';
  for (let i = 0; i < steps; i += 1) {
    pressKey(target, code, key);
  }
}

function stepSimulation(game, totalSeconds, step = 1 / 60) {
  const count = Math.round(totalSeconds / step);
  for (let i = 0; i < count; i += 1) {
    game.update(step);
    game.render(i * step);
  }
}

function solveLevel5Masterpiece(target, canvas, game) {
  const [r1, r2, r3, r4, r5] = game.getActiveLevel().reflectors;
  const [esc] = game.getActiveLevel().escapements;

  // Phase 1: DOWN gravity -> settle counterweight on lower shelf while adjusting R1 (+2 CW) & R2 (-2 CCW)
  stepSimulation(game, 0.7);
  selectAndRotate(target, canvas, r1, 'KeyE', 2); // 35 -> 45 deg
  selectAndRotate(target, canvas, r2, 'KeyQ', 2); // 55 -> 45 deg

  // Action 5: Toggle escapement -> LEFT gravity rotates; slide counterweight against west wall
  clickCanvas(target, canvas, esc.x, esc.y);
  assert.equal(game.getGravityState().name, 'LEFT');
  stepSimulation(game, 0.7);

  // Align R3 (-2 CCW), R4 (+2 CW), and 1 step of R5 (-1 CCW) -> Action 10 flips gravity UP
  selectAndRotate(target, canvas, r3, 'KeyQ', 2); // -35 -> -45 deg
  selectAndRotate(target, canvas, r4, 'KeyE', 2); // 35 -> 45 deg
  selectAndRotate(target, canvas, r5, 'KeyQ', 1); // -30 -> -35 deg (10 actions -> UP)
  assert.equal(game.getGravityState().name, 'UP');

  // Let UP gravity seat counterweight into the northwest Master Seal zone
  stepSimulation(game, 1.3);

  // Finish R5 (-2 CCW -> -45 deg) to complete the 5-mirror beam into SOLAR while UP & seated
  pressKey(target, 'KeyQ', 'q');
  pressKey(target, 'KeyQ', 'q');
}

describe('Phase 17 – Level 5 Final Gameplay ("The Horological Masterpiece")', () => {
  it('1, 2, 3. selects/rotates all 5 reflectors independently, gates corridor via escapement, and rejects partial paths', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 5,
      progression: createUnlockedLevel5Progression(),
    });
    const level = game.getActiveLevel();
    const [r1, r2, r3, r4, r5] = level.reflectors;
    const [esc] = level.escapements;
    const [receiver] = level.receivers;

    // Independent selection of all 5 reflectors + safe empty deselection
    for (const m of [r1, r2, r3, r4, r5]) {
      clickCanvas(target, canvas, m.x, m.y);
      assert.equal(game.getSelectedReflector()?.id, m.id);
    }
    clickCanvas(target, canvas, 340, 290);
    assert.equal(game.getSelectedReflector(), null);

    // Align R1..R5 while escapement remains locked -> beam blocked by escapement
    selectAndRotate(target, canvas, r1, 'KeyE', 2);
    selectAndRotate(target, canvas, r2, 'KeyQ', 2);
    selectAndRotate(target, canvas, r3, 'KeyQ', 2);
    selectAndRotate(target, canvas, r4, 'KeyE', 2);
    selectAndRotate(target, canvas, r5, 'KeyQ', 3);

    assert.equal(esc.state, 'entry-locked');
    assert.equal(game.getLastTrace().terminatedBy, 'occluder');
    assert.equal(receiver.illuminated, false);
    assert.equal(game.state.status, 'playing');

    // Open escapement -> receiver illuminates, yet Master Mechanism is still unseated/incomplete so no shortcut win
    clickCanvas(target, canvas, esc.x, esc.y);
    assert.equal(esc.state, 'exit-released');
    assert.equal(receiver.illuminated, true);
    assert.equal(game.state.status, 'playing');

    game.destroy();
  });

  it('4, 5, 6, 7. drives 4-direction gravity cleanly with no initial false collision and resets on genuine mainspring hit', () => {
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      levelId: 5,
      progression: createUnlockedLevel5Progression(),
    });

    let collisionResets = 0;
    game.onHazardCollision(() => {
      collisionResets += 1;
    });

    assert.equal(game.getHazardCollision().collided, false);

    // Initial DOWN settle + LEFT + UP + RIGHT + DOWN cycle (20 actions) with zero false collisions
    stepSimulation(game, 0.8);
    assert.equal(collisionResets, 0);

    const [r1] = game.getActiveLevel().reflectors;
    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'LEFT');
    stepSimulation(game, 0.8);
    assert.equal(collisionResets, 0);

    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'UP');
    stepSimulation(game, 1.2);
    assert.equal(collisionResets, 0);
    assert.equal(game.getActiveLevel().masterMechanism.conditions.counterweightSeated, true);

    selectAndRotate(target, canvas, r1, 'KeyE', 5);
    assert.equal(game.getGravityState().name, 'RIGHT');
    stepSimulation(game, 0.4);
    assert.equal(collisionResets, 0);

    selectAndRotate(target, canvas, r1, 'KeyQ', 5);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.state.actions, 20);

    // Genuine mainspring movement + overlap resets Level 5
    const level5 = game.getActiveLevel();
    const [h1] = level5.hazards;
    const h1InitialY = h1.initial.y;
    updateMainspringHazards([h1], 0.4);
    assert.notEqual(h1.y, h1InitialY);

    level5.gravityBody.x = h1.x;
    level5.gravityBody.y = h1.y;
    game.update(0.05);

    assert.equal(collisionResets, 1);
    assert.equal(game.state.actions, 0);
    assert.equal(game.getGravityState().name, 'DOWN');
    assert.equal(game.getActiveLevel().masterMechanism.state, 'dormant');
    assert.equal(game.getActiveLevel().escapements[0].state, 'entry-locked');
    assert.equal(game.getActiveLevel().hazards[0].y, h1InitialY);

    game.destroy();
  });

  it('8, 9, 10. Master Mechanism rejects partial conditions, activates deterministically once, and tracks activationCount', () => {
    const master = createMasterMechanism({
      id: 'master-once',
      requiredReceiverId: 'r5',
      requiredEscapementIds: ['e5'],
      requiredGravityDirection: 2,
      minGravityRotations: 2,
      requiredZone: { x: 350, y: 220, radius: 32 },
    });

    assert.equal(master.activationCount, 0);

    const partial = evaluateMasterMechanism(master, {
      receivers: [{ id: 'r5', active: true, illuminated: true }],
      escapements: [{ id: 'e5', active: true, state: 'exit-released' }],
      gravityState: { direction: 0, rotationCount: 0 },
      gravityBody: { x: 350, y: 220 },
    });
    assert.equal(partial.activated, false);
    assert.equal(master.activationCount, 0);

    const ctxAll = {
      receivers: [{ id: 'r5', active: true, illuminated: true }],
      escapements: [{ id: 'e5', active: true, state: 'exit-released' }],
      gravityState: { direction: 2, rotationCount: 2 },
      gravityBody: { x: 350, y: 220 },
      trace: { illuminatedReceiverIds: ['r5'] },
    };

    const first = evaluateMasterMechanism(master, ctxAll);
    const second = evaluateMasterMechanism(master, ctxAll);
    assert.equal(first.activated, true);
    assert.equal(first.justActivated, true);
    assert.equal(second.activated, true);
    assert.equal(second.justActivated, false);
    assert.equal(master.activationCount, 1);

    resetMasterMechanism(master);
    assert.equal(master.activated, false);
    assert.equal(master.activationCount, 0);
  });

  it('11, 12, 13, 14. completes Level 5 only on Master activation, renders GAME COMPLETED without NEXT LEVEL, and marks full game completed', () => {
    const storage = createMemoryStorage();
    const { target, canvas, calls } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 5,
      progression: createUnlockedLevel5Progression(storage),
    });

    let completionEvents = 0;
    game.onLevelComplete(() => {
      completionEvents += 1;
    });

    calls.length = 0;
    solveLevel5Masterpiece(target, canvas, game);

    assert.equal(completionEvents, 1);
    assert.equal(game.state.status, 'completed');
    assert.equal(game.getActiveLevel().masterMechanism.activated, true);
    assert.equal(game.getActiveLevel().masterMechanism.activationCount, 1);
    assert.equal(game.progression.isGameCompleted(), true);
    assert.equal(game.progression.isLevelCompleted(5), true);

    const ui = game.getNextLevelUiState();
    assert.equal(ui.visible, true);
    assert.equal(ui.showNextButton, false);
    assert.equal(ui.showGameCompleted, true);
    assert.equal(ui.nextLevel, null);
    assert.equal(ui.gameCompletedText, 'GAME COMPLETED');
    assert.equal(game.goToNextLevel(), null);

    // Freeze updates & inputs after final victory
    const [h1] = game.getActiveLevel().hazards;
    const h1YAtWin = h1.y;
    const actionsAtWin = game.state.actions;
    game.update(0.5);
    game.render(2.0);
    pressKey(target, 'KeyE', 'e');
    assert.equal(completionEvents, 1);
    assert.equal(h1.y, h1YAtWin);
    assert.equal(game.state.actions, actionsAtWin);

    const texts = calls
      .filter(([name]) => name === 'fillText')
      .map(([, text]) => String(text).toUpperCase());
    assert.ok(texts.some((t) => t.includes('GAME COMPLETED')));
    assert.ok(texts.some((t) => t.includes('ALL 5 CHAMBERS SOLVED')));

    game.destroy();
  });

  it('15, 16, 17. restarts Level 5 cleanly without duplicate loops and preserves RESET GAME & Levels 1–4', () => {
    const storage = createMemoryStorage();
    const { target, canvas } = createHarness();
    const game = initGame(canvas, {
      target,
      storage,
      levelId: 5,
      progression: createUnlockedLevel5Progression(storage),
    });

    let rafCalls = 0;
    game.start(() => {
      rafCalls += 1;
      return rafCalls;
    });
    const baseRaf = rafCalls;
    const baseTargetListeners = target.addCount;
    const baseCanvasListeners = canvas.addCount;

    const initialAngles = game.getActiveLevel().reflectors.map((r) => r.angle);
    const initialBody = {
      x: game.getActiveLevel().gravityBody.x,
      y: game.getActiveLevel().gravityBody.y,
    };
    const initialHazards = game.getActiveLevel().hazards.map((h) => ({
      x: h.x,
      y: h.y,
      direction: h.direction,
    }));

    solveLevel5Masterpiece(target, canvas, game);
    assert.equal(game.state.status, 'completed');

    // Restart Level 5 via KeyR
    pressKey(target, 'KeyR', 'r');

    const reset = game.getActiveLevel();
    assert.equal(reset.id, 5);
    assert.equal(game.state.status, 'playing');
    assert.equal(game.state.actions, 0);
    assert.equal(game.state.gravityDirection, 0);
    assert.equal(game.getSelectedReflector(), null);
    assert.equal(reset.receivers[0].illuminated, false);
    assert.equal(reset.escapements[0].state, 'entry-locked');
    assert.equal(reset.masterMechanism.state, 'dormant');
    assert.equal(reset.masterMechanism.activated, false);
    assert.equal(reset.masterMechanism.activationCount, 0);
    assert.equal(game.getNextLevelUiState().visible, false);
    assert.deepStrictEqual(
      reset.reflectors.map((r) => r.angle),
      initialAngles
    );
    assert.equal(reset.gravityBody.x, initialBody.x);
    assert.equal(reset.gravityBody.y, initialBody.y);
    assert.equal(reset.gravityBody.vx, 0);
    assert.equal(reset.gravityBody.vy, 0);
    assert.deepStrictEqual(
      reset.hazards.map((h) => ({ x: h.x, y: h.y, direction: h.direction })),
      initialHazards
    );
    assert.equal(rafCalls, baseRaf);
    assert.equal(target.addCount, baseTargetListeners);
    assert.equal(canvas.addCount, baseCanvasListeners);

    // RESET GAME clears saved progression and returns to fresh Level 1
    assert.deepStrictEqual(game.requestResetGame(() => true), { reset: true, cancelled: false });
    assert.equal(storage.getItem(PROGRESSION_STORAGE_KEY), null);
    assert.equal(game.progression.getHighestUnlockedLevel(), 1);
    assert.equal(game.progression.isGameCompleted(), false);
    for (let id = 2; id <= 5; id += 1) {
      assert.equal(game.progression.isLevelUnlocked(id), false);
    }
    assert.equal(game.getActiveLevel().id, 1);
    assert.equal(game.state.status, 'playing');

    game.destroy();
  });
});
