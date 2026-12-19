import { describe, expect, it } from 'vitest';
import { FLEX, MODELS } from '../web/src/live/models.ts';

describe('Flexity Outlook', () => {
  it('is five modules of their real proportions, 30.2 m in all', () => {
    expect(FLEX.modules.map(([k]) => k)).toEqual(['flexA', 'flexB', 'flexC', 'flexD', 'flexE']);
    expect(FLEX.modules.reduce((s, [, l]) => s + l, 0)).toBeCloseTo(30.2, 2);
    expect(FLEX.len).toBeCloseTo(30.2, 2);
  });
  it('each module fills its own length, so they meet with no gaps', () => {
    for (const [k, l] of FLEX.modules) {
      const b = MODELS[k].geo.boundingBox!;
      expect(MODELS[k].len, k).toBe(l);
      expect(b.min.z, k).toBeCloseTo(-l / 2, 1); expect(b.max.z, k).toBeCloseTo(l / 2, 1);
    }
  });
  it('is 2.54 m wide and stands about 3.8 m tall, pantograph down', () => {
    const a = MODELS.flexA.geo.boundingBox!, c = MODELS.flexC.geo.boundingBox!;
    expect(a.max.x - a.min.x).toBeLessThan(2.7); expect(a.max.x - a.min.x).toBeGreaterThan(2.5);
    expect(a.max.y).toBeGreaterThan(3.4); expect(a.max.y).toBeLessThan(4.2);
    expect(c.max.y).toBeGreaterThan(5); // the pantograph rises to the wire
  });
  it('has doors on one side only, as a single-ended car', () => {
    // door panels are the only geometry standing proud of the body side
    const pos = MODELS.flexB.geo.getAttribute('position'); let right = 0, left = 0;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); if (x > 1.3) right++; if (x < -1.3) left++; }
    expect(right).toBeGreaterThan(0); expect(left).toBe(0);
  });
});
