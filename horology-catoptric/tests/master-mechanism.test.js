import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMasterMechanism,
  evaluateMasterMechanism,
  resetMasterMechanism,
} from '../src/mechanisms/master-mechanism.js';
import { createEscapementMechanism, toggleEscapement } from '../src/mechanisms/escapement.js';
import { createReceiver } from '../src/receivers.js';

describe('Phase 16 – Master Mechanism (src/mechanisms/master-mechanism.js)', () => {
  it('6. initializes cleanly in dormant state with immutable initial config snapshot', () => {
    assert.throws(() => createMasterMechanism({ id: '' }), /id/i);

    const master = createMasterMechanism({
      id: 'master-1',
      x: 480,
      y: 324,
      requiredReceiverId: 'rec-5',
      requiredEscapementIds: ['esc-5'],
      requiredGravityDirection: 2,
      minGravityRotations: 2,
      requiredZone: { x: 356, y: 280, radius: 36 },
    });

    assert.equal(master.id, 'master-1');
    assert.equal(master.state, 'dormant');
    assert.equal(master.activated, false);
    assert.equal(master.active, true);
    assert.equal(master.metCount, 0);
    assert.equal(master.totalCount, 4);
  });

  it('7 & 9. evaluates individual puzzle conditions independently and refuses activation on partial conditions', () => {
    const master = createMasterMechanism({
      id: 'master-partial',
      requiredReceiverId: 'rec-5',
      requiredEscapementIds: ['esc-5'],
      requiredGravityDirection: 2,
      minGravityRotations: 2,
      requiredZone: { x: 356, y: 280, radius: 36 },
    });

    const receiver = createReceiver({ id: 'rec-5', x: 480, y: 290 });
    const escapement = createEscapementMechanism({ id: 'esc-5', x: 482, y: 368 });
    const baseGravity = { direction: 0, rotationCount: 0 };
    const offZoneBody = { x: 480, y: 400 };

    // None met -> dormant
    let res = evaluateMasterMechanism(master, {
      receivers: [receiver],
      escapements: [escapement],
      gravityState: baseGravity,
      gravityBody: offZoneBody,
    });
    assert.equal(res.state, 'dormant');
    assert.equal(res.activated, false);
    assert.equal(res.metCount, 0);

    // Only optical met -> charging, NOT activated
    receiver.illuminated = true;
    res = evaluateMasterMechanism(master, {
      receivers: [receiver],
      escapements: [escapement],
      gravityState: baseGravity,
      gravityBody: offZoneBody,
      trace: { illuminatedReceiverIds: ['rec-5'] },
    });
    assert.equal(res.conditions.opticalAligned, true);
    assert.equal(res.conditions.escapementActivated, false);
    assert.equal(res.conditions.gravityAligned, false);
    assert.equal(res.conditions.counterweightSeated, false);
    assert.equal(res.state, 'charging');
    assert.equal(res.activated, false);

    // Optical + escapement only -> still charging, NOT activated
    toggleEscapement(escapement);
    res = evaluateMasterMechanism(master, {
      receivers: [receiver],
      escapements: [escapement],
      gravityState: baseGravity,
      gravityBody: offZoneBody,
      trace: { illuminatedReceiverIds: ['rec-5'] },
    });
    assert.equal(res.conditions.escapementActivated, true);
    assert.equal(res.metCount, 2);
    assert.equal(res.state, 'charging');
    assert.equal(res.activated, false);

    // Invalid/missing context -> safe dormant, NOT activated
    const invalidRes = evaluateMasterMechanism(master, null);
    assert.equal(invalidRes.activated, false);
    assert.equal(invalidRes.state, 'dormant');
  });

  it('8 & 10. activates deterministically only when all combined conditions are met and resets cleanly', () => {
    const master = createMasterMechanism({
      id: 'master-full',
      requiredReceiverId: 'rec-5',
      requiredEscapementIds: ['esc-5'],
      requiredGravityDirection: 2, // UP
      minGravityRotations: 2,
      requiredZone: { x: 356, y: 280, radius: 36 },
    });

    const receiver = createReceiver({ id: 'rec-5', x: 480, y: 290, illuminated: true });
    const escapement = createEscapementMechanism({
      id: 'esc-5',
      x: 482,
      y: 368,
      initialState: 'exit-released',
    });

    const activated = evaluateMasterMechanism(master, {
      receivers: [receiver],
      escapements: [escapement],
      gravityState: { direction: 2, rotationCount: 2 },
      gravityBody: { x: 360, y: 285 },
      trace: { illuminatedReceiverIds: ['rec-5'] },
    });

    assert.equal(activated.activated, true);
    assert.equal(activated.state, 'activated');
    assert.equal(activated.metCount, 4);
    assert.deepStrictEqual(activated.conditions, {
      opticalAligned: true,
      escapementActivated: true,
      gravityAligned: true,
      counterweightSeated: true,
    });

    // Reset restores initial dormant state
    resetMasterMechanism(master);
    assert.equal(master.activated, false);
    assert.equal(master.state, 'dormant');
    assert.equal(master.metCount, 0);
    assert.deepStrictEqual(master.conditions, {
      opticalAligned: false,
      escapementActivated: false,
      gravityAligned: false,
      counterweightSeated: false,
    });
  });
});
