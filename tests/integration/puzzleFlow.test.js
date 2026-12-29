import { describe, expect, it, vi } from 'vitest';
import { GAME_STATES } from '@/core/constants.js';
import { GameEngine } from '@/game/GameEngine.js';
import { level01Chronometer } from '@/levels/level01_chronometer.js';
import { level02Bifurcation } from '@/levels/level02_bifurcation.js';
import { level03Shutter } from '@/levels/level03_shutter.js';
import { level04Pendulum } from '@/levels/level04_pendulum.js';
import { level05Mainspring } from '@/levels/level05_mainspring.js';
import { level06Polarity } from '@/levels/level06_polarity.js';
import { level07GrandChronometer } from '@/levels/level07_grand_chronometer.js';
import { level08SlippingMainspring } from '@/levels/level08_slipping_mainspring.js';
import { level09CathedralArray } from '@/levels/level09_cathedral_array.js';
import { level10BrokenEscapement } from '@/levels/level10_broken_escapement.js';
import { level11PlumbBob } from '@/levels/level11_plumb_bob.js';
import { level12ZenithDial } from '@/levels/level12_zenith_dial.js';
import { level13GravityClock } from '@/levels/level13_gravity_clock.js';
import { level14SovereignChronometer } from '@/levels/level14_sovereign_chronometer.js';
import { level15PerpetualHeart } from '@/levels/level15_perpetual_heart.js';

function alignSolutions(engine, levelDef) {
  for (const el of [...(levelDef.mirrors ?? []), ...(levelDef.splitters ?? [])]) {
    if (el.solutionAngle !== undefined) {
      engine.setMirrorAngle(el.id, el.solutionAngle);
    }
  }
}

describe('Integration: optical puzzle solutions across all levels', () => {
  it('solves Level I: Chronometer Gate and spins the interlocking gear train', () => {
    const engine = new GameEngine();
    const onComplete = vi.fn();
    engine.eventBus.on('level:complete', onComplete);

    engine.loadLevel(level01Chronometer);
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);

    for (let i = 0; i < 10; i += 1) engine.update(1 / 60);
    expect(engine.level.receivers[0].lit).toBe(false);
    expect(engine.level.gears[0].angle).toBe(0);

    alignSolutions(engine, level01Chronometer);
    for (let i = 0; i < 72; i += 1) engine.update(1 / 60);

    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[1].angularVelocity).toBeLessThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
    expect(onComplete).toHaveBeenCalledTimes(1);

    engine.resetLevel();
    expect(engine.stateMachine.current).toBe(GAME_STATES.PLAYING);
    expect(engine.level.receivers[0].charge).toBe(0);
    expect(engine.moves).toBe(0);
  });

  it('solves Level II: Twin Escapements using crystal beam splitter and fixed reflector', () => {
    const engine = new GameEngine();
    engine.loadLevel(level02Bifurcation);

    alignSolutions(engine, level02Bifurcation);
    for (let i = 0; i < 80; i += 1) engine.update(1 / 60);

    expect(engine.level.receivers[0].lit).toBe(true);
    expect(engine.level.receivers[1].lit).toBe(true);
    expect(engine.level.hitElementIds).toContain('reflector-lower');
    expect(engine.level.hitElementIds).toContain('splitter-1');
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level III: Golden Shutter — latch beam retracts gate, unlocking vault beam', () => {
    const engine = new GameEngine();
    engine.loadLevel(level03Shutter);

    // Initially shutter gate is closed and vault receiver is unlit
    expect(engine.level.gates[0].isOpen).toBe(false);
    alignSolutions(engine, level03Shutter);

    // Step 2 frames: latch starts charging, shutter still closed blocking upper beam
    engine.update(1 / 60);
    expect(engine.level.receivers[0].lit).toBe(true);
    expect(engine.level.receivers[1].lit).toBe(false);

    // Step 2.0 seconds: latch charges, gate retracts, vault beam hits fixed reflector-east & completes!
    for (let i = 0; i < 120; i += 1) engine.update(1 / 60);

    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.hitElementIds).toContain('reflector-east');
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level IV: Pendulum Well — counterweight depresses plate, opens shutter, powers optical dial', () => {
    const engine = new GameEngine();
    engine.loadLevel(level04Pendulum);

    alignSolutions(engine, level04Pendulum);
    // Weight starts left of plate so gate stays shut and receiver remains dark
    engine.update(1 / 60);
    expect(engine.level.gates[0].isOpen).toBe(false);
    expect(engine.level.receivers[0].lit).toBe(false);

    // Move brass counterweight onto the glowing floor plate
    engine.level.weights[0].x = engine.level.pressurePlates[0].x;
    engine.level.weights[0].y = 458;

    for (let i = 0; i < 110; i += 1) engine.update(1 / 60);

    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level V: Mainspring Vault while animating moving sweeper & piston hazards', () => {
    const engine = new GameEngine();
    engine.loadLevel(level05Mainspring);

    expect(engine.level.hazards).toHaveLength(2);
    alignSolutions(engine, level05Mainspring);

    for (let i = 0; i < 80; i += 1) engine.update(1 / 60);

    // Hazards actively animate without blocking the safe alcove or solved beam path
    expect(engine.level.hazards[0].currentAngle).not.toBe(
      level05Mainspring.hazards[0].startAngle
    );
    expect(engine.level.hitElementIds).toContain('reflector-v-fixed');
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level VI: Inverted Escapement via counterweight, sapphire filter & coupled mirrors', () => {
    const engine = new GameEngine();
    engine.loadLevel(level06Polarity);

    // Move counterweight onto center plate to open shutter gate
    engine.level.weights[0].x = engine.level.pressurePlates[0].x;
    engine.level.weights[0].y = 448;

    // Rotating ONLY mirror-vi-a automatically turns coupled follower mirror-vi-b!
    engine.setMirrorAngle('mirror-vi-a', Math.PI / 4);
    const follower = engine.level.mirrors.find((m) => m.id === 'mirror-vi-b');
    expect(follower.angle).toBeCloseTo(Math.PI / 4);

    for (let i = 0; i < 100; i += 1) engine.update(1 / 60);

    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level VII: Grand Catoptric — solar brake parks light-blocking mainspring, unlocking finale', () => {
    const engine = new GameEngine();
    engine.loadLevel(level07GrandChronometer);

    alignSolutions(engine, level07GrandChronometer);

    // Run simulation so lower brake dial charges, locks sweeper safely, and grand dial completes!
    for (let i = 0; i < 180; i += 1) engine.update(1 / 60);

    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level VIII: Slipping Mainspring across all 3 staged objectives', () => {
    const engine = new GameEngine();
    engine.loadLevel(level08SlippingMainspring);

    expect(engine.level.mainspring).not.toBeNull();
    expect(engine.objectives).toHaveLength(3);

    // Stage I: place counterweight onto anchor plate to open shutter gate
    engine.level.weights[0].x = engine.level.pressurePlates[0].x;
    engine.level.weights[0].y = 528;

    // Stage II & III: align splitter, brake mirror, and coupled vault mirrors
    alignSolutions(engine, level08SlippingMainspring);
    const follower = engine.level.mirrors.find((m) => m.id === 'mirror-slip-b');
    expect(follower.angle).toBeCloseTo(Math.PI / 4);

    for (let i = 0; i < 200; i += 1) engine.update(1 / 60);

    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.mainspring.stabilized).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level IX: Cathedral Array via dual filters, opposite-ratio coupled mirrors & relays', () => {
    const engine = new GameEngine();
    engine.loadLevel(level09CathedralArray);

    alignSolutions(engine, level09CathedralArray);
    // Confirm opposite-ratio (-1) coupling rotated mirror-cat-s cleanly to +PI/4!
    const southMirror = engine.level.mirrors.find((m) => m.id === 'mirror-cat-s');
    expect(southMirror.angle).toBeCloseTo(Math.PI / 4);

    for (let i = 0; i < 90; i += 1) engine.update(1 / 60);

    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.relays[1].lit).toBe(true);
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[0].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level X: Broken Escapement across all 4 restoration stages', () => {
    const engine = new GameEngine();
    engine.loadLevel(level10BrokenEscapement);

    expect(engine.objectives).toHaveLength(4);
    expect(engine.level.mirrors.find((m) => m.id === 'mirror-esc-broken').angle).toBeCloseTo(-0.12);

    // Stage I: place counterweight onto anchor plate to open shutter gate
    engine.level.weights[0].x = engine.level.pressurePlates[0].x;
    engine.level.weights[0].y = 528;

    // Stage II: split golden beam through ruby filter into pivot dial
    alignSolutions(engine, level10BrokenEscapement);

    // Step 4.5s so gate opens, ruby dial charges, blade brakes, broken mirror pivots to 45°,
    // relay fires sapphire beam, and 3-gear escapement heart awakens!
    for (let i = 0; i < 270; i += 1) engine.update(1 / 60);

    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.mainspring.stabilized).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.mirrors.find((m) => m.id === 'mirror-esc-broken').angle).toBeCloseTo(
      Math.PI / 4,
      1
    );
    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeLessThan(0);
    expect(engine.level.gears[3].angularVelocity).toBeGreaterThan(0);
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level XI: Plumb-Bob Pendulum via gravity inversion lifting weight & swinging mirror', () => {
    const engine = new GameEngine();
    engine.loadLevel(level11PlumbBob);

    alignSolutions(engine, level11PlumbBob);
    engine.toggleGravity(); // flip gravity UP!

    for (let i = 0; i < 160; i += 1) engine.update(1 / 60);

    expect(engine.level.gravity.y).toBeLessThan(0);
    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.mirrors[0].angle).toBeCloseTo(Math.PI / 4, 1);
    expect(engine.level.receivers[0].charge).toBe(1);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level XII: Zenith Dial uniting all 12-hour watch systems', () => {
    const engine = new GameEngine();
    engine.loadLevel(level12ZenithDial);

    alignSolutions(engine, level12ZenithDial);
    engine.toggleGravity(); // flip gravity UP -> ceiling plate & plumb-bob mirror align!

    for (let i = 0; i < 240; i += 1) engine.update(1 / 60);

    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.mainspring.stabilized).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeLessThan(0);
    expect(engine.level.gears[3].angularVelocity).toBeGreaterThan(0);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level XIII: Gravity Clock — locks clock & blade, lifts weight via flip, awakens heart', () => {
    const engine = new GameEngine();
    engine.loadLevel(level13GravityClock);

    expect(engine.level.gravityClock).not.toBeNull();
    alignSolutions(engine, level13GravityClock);

    // Flip gravity UP right as ruby dial charges -> locks Gravity Clock in favorable UP polarity!
    engine.toggleGravity();
    for (let i = 0; i < 240; i += 1) engine.update(1 / 60);

    expect(engine.level.gravityClock.locked).toBe(true);
    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level XIV: Sovereign Chronometer uniting every established mechanic', () => {
    const engine = new GameEngine();
    engine.loadLevel(level14SovereignChronometer);

    expect(engine.level.gravityClock).not.toBeNull();
    expect(engine.level.mainspring).not.toBeNull();
    expect(engine.level.hazards).toHaveLength(2);
    expect(engine.objectives).toHaveLength(5);

    alignSolutions(engine, level14SovereignChronometer);
    const coupledFollower = engine.level.mirrors.find((m) => m.id === 'mirror-sov-b');
    expect(coupledFollower.angle).toBeCloseTo(-Math.PI / 4);

    // Flip gravity UP -> lifts counterweight onto ceiling plate & swings plumb-bob mirror!
    engine.toggleGravity();

    for (let i = 0; i < 240; i += 1) engine.update(1 / 60);

    expect(engine.level.gravityClock.locked).toBe(true);
    expect(engine.level.mainspring.stabilized).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.hitElementIds).toContain('reflector-sov-east');
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[2].angularVelocity).toBeLessThan(0);
    expect(engine.level.gears[3].angularVelocity).toBeGreaterThan(0);
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });

  it('solves Level XV: Perpetual Heart uniting 4-way Gravity Clock & 4-gear heart train', () => {
    const engine = new GameEngine();
    engine.loadLevel(level15PerpetualHeart);

    expect(engine.level.gravityClock.mode).toBe('cyclical');
    expect(engine.level.gears).toHaveLength(5);

    alignSolutions(engine, level15PerpetualHeart);
    engine.toggleGravity(); // flip gravity UP -> ceiling plate & plumb-bob mirror align!

    for (let i = 0; i < 240; i += 1) engine.update(1 / 60);

    expect(engine.level.gravityClock.locked).toBe(true);
    expect(engine.level.mainspring.stabilized).toBe(true);
    expect(engine.level.hazards[0].braked).toBe(true);
    expect(engine.level.pressurePlates[0].pressed).toBe(true);
    expect(engine.level.gates[0].isOpen).toBe(true);
    expect(engine.level.relays[0].lit).toBe(true);
    expect(engine.level.receivers[1].charge).toBe(1);
    expect(engine.level.gears[1].angularVelocity).toBeGreaterThan(0);
    expect(engine.level.gears[4].angularVelocity).toBeLessThan(0);
    expect(engine.objectives.every((o) => o.done)).toBe(true);
    expect(engine.stateMachine.current).toBe(GAME_STATES.LEVEL_COMPLETE);
  });
});
