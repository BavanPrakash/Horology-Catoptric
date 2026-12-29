import { describe, expect, it } from 'vitest';
import { LEVELS } from '@/levels/index.js';
import { validateLevel } from '@/levels/levelSchema.js';

describe('levelSchema validation', () => {
  it('validates all registered campaign levels', () => {
    expect(LEVELS.length).toBeGreaterThan(0);
    for (const level of LEVELS) {
      const result = validateLevel(level);
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    }
  });

  it('flags missing fields and duplicate IDs', () => {
    const bad = validateLevel({
      id: '',
      title: 'Broken',
      emitters: [{ id: 'dup', x: 100, y: 100, angle: 0 }],
      mirrors: [{ id: 'dup', x: 2000, y: 100, length: -10, angle: 0 }],
      receivers: [],
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThanOrEqual(4);
  });
});
