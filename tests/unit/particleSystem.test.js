import { describe, expect, it } from 'vitest';
import { ParticleSystem } from '@/rendering/ParticleSystem.js';

describe('ParticleSystem VFX', () => {
  it('emits bursts and harmonic rings, advances them, and expires cleanly', () => {
    const ps = new ParticleSystem();
    ps.emitBurst(100, 100, { count: 10, life: 0.4 });
    ps.emitRing(100, 100, { life: 0.3 });

    expect(ps.particles).toHaveLength(10);
    expect(ps.rings).toHaveLength(1);

    ps.update(0.2);
    expect(ps.particles.length).toBe(10);
    expect(ps.rings.length).toBe(1);

    ps.update(0.35);
    expect(ps.particles).toHaveLength(0);
    expect(ps.rings).toHaveLength(0);
  });
});
