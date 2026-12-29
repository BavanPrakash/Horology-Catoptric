import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '@/core/EventBus.js';

describe('EventBus', () => {
  it('subscribes, emits payloads, and unsubscribes', () => {
    const bus = new EventBus();
    const fn = vi.fn();
    const unsub = bus.on('chime', fn);

    bus.emit('chime', { note: 'C5' });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ note: 'C5' });

    unsub();
    bus.emit('chime', { note: 'G5' });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('invokes once listeners only a single time', () => {
    const bus = new EventBus();
    const fn = vi.fn();
    bus.once('unlock', fn);

    bus.emit('unlock', 1);
    bus.emit('unlock', 2);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(1);
  });
});
