import { describe, expect, it } from 'vitest';
import { FLEX, MODELS } from '../web/src/live/models.ts';

describe('Flexity modules', () => {
  it('each fills its whole length, so the five meet with no gaps', () => {
    for (const k of ['flexcab', 'flexity', 'flexpan', 'flextail']) {
      const b = MODELS[k].geo.boundingBox!;
      expect(b.min.z, k).toBeGreaterThan(-FLEX.len / 2 - 0.1); expect(b.min.z, k).toBeLessThan(-FLEX.len / 2 + 0.1);
      expect(b.max.z, k).toBeGreaterThan(FLEX.len / 2 - 0.1); expect(b.max.z, k).toBeLessThan(FLEX.len / 2 + 0.1);
    }
  });
});
