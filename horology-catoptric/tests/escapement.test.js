import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEscapementMechanism,
  findEscapementAtPoint,
  getEscapementOccluderSegments,
  resetEscapement,
  resetEscapements,
  toggleEscapement,
} from '../src/mechanisms/escapement.js';
import { traceSunbeam } from '../src/light.js';
import { createReceiver } from '../src/receivers.js';

describe('Escapement-pallet mechanism (src/mechanisms/escapement.js)', () => {
  it('1. validates config and initializes entry-locked state with immutable initial snapshot', () => {
    assert.throws(() => createEscapementMechanism({ id: '', x: 100, y: 100 }), /id/i);
    assert.throws(() => createEscapementMechanism({ id: 'esc-1', x: Number.NaN, y: 100 }), /x|y|finite/i);
    assert.throws(() => createEscapementMechanism({ id: 'esc-1', x: 100, y: 100, hitRadius: 0 }), /radius/i);

    const escapement = createEscapementMechanism({
      id: 'esc-main',
      x: 495,
      y: 342,
      armLength: 80,
      lockAngle: 0,
      releaseAngle: -Math.PI * 0.55,
    });

    assert.equal(escapement.id, 'esc-main');
    assert.equal(escapement.state, 'entry-locked');
    assert.equal(escapement.active, true);
    assert.deepStrictEqual(escapement.initial, { state: 'entry-locked', active: true });
  });

  it('2. blocks sunbeam in entry-locked state and opens beam corridor when toggled to exit-released', () => {
    const escapement = createEscapementMechanism({
      id: 'esc-gate',
      x: 200,
      y: 120,
      armLength: 90,
      lockAngle: 0,
      releaseAngle: -Math.PI / 2,
    });
    const receiver = createReceiver({ id: 'rec-1', x: 320, y: 180, radius: 18 });

    const traceLocked = traceSunbeam({
      origin: { x: 80, y: 180 },
      direction: { x: 1, y: 0 },
      maxLength: 500,
      receivers: [receiver],
      occluders: getEscapementOccluderSegments(escapement),
    });

    assert.equal(traceLocked.terminatedBy, 'occluder');
    assert.deepStrictEqual(traceLocked.illuminatedReceiverIds, []);
    assert.ok(Math.abs(traceLocked.segments[0].end.x - 200) <= 1e-3);

    const toggled = toggleEscapement(escapement);
    assert.deepStrictEqual(toggled, {
      toggled: true,
      previousState: 'entry-locked',
      state: 'exit-released',
    });

    const traceReleased = traceSunbeam({
      origin: { x: 80, y: 180 },
      direction: { x: 1, y: 0 },
      maxLength: 500,
      receivers: [receiver],
      occluders: getEscapementOccluderSegments(escapement),
    });

    assert.equal(traceReleased.terminatedBy, 'receiver');
    assert.deepStrictEqual(traceReleased.illuminatedReceiverIds, ['rec-1']);
  });

  it('3. detects pointer hits near pivot or arm segments and ignores inactive or distant points', () => {
    const esc = createEscapementMechanism({
      id: 'esc-hit',
      x: 400,
      y: 300,
      armLength: 75,
      hitRadius: 30,
    });
    const inactive = createEscapementMechanism({
      id: 'esc-off',
      x: 100,
      y: 100,
      active: false,
    });

    assert.equal(findEscapementAtPoint([esc, inactive], 405, 305)?.id, 'esc-hit');
    assert.equal(findEscapementAtPoint([esc, inactive], 400, 360)?.id, 'esc-hit');
    assert.equal(findEscapementAtPoint([esc, inactive], 100, 100), null);
    assert.equal(findEscapementAtPoint([esc, inactive], 600, 500), null);
    assert.deepStrictEqual(toggleEscapement(inactive), {
      toggled: false,
      previousState: 'entry-locked',
      state: 'entry-locked',
    });
  });

  it('4. resets escapement state and active flag back to initial snapshot', () => {
    const esc = createEscapementMechanism({ id: 'esc-reset', x: 200, y: 200 });
    toggleEscapement(esc);
    esc.active = false;
    assert.equal(esc.state, 'exit-released');

    resetEscapement(esc);
    assert.equal(esc.state, 'entry-locked');
    assert.equal(esc.active, true);

    toggleEscapement(esc);
    resetEscapements([esc]);
    assert.equal(esc.state, 'entry-locked');
  });
});
