import { describe, expect, it } from 'vitest';
import { policeBadgeSvg } from '../web/src/live/police-scene.ts';

const details = (svg: string) => (svg.match(/class="detail"/g) ?? []).length;
describe('a police call on the map', () => {
  it('wears a badge with more detail the more serious its category', () => {
    expect([1, 2, 3, 4, 5].map((c) => details(policeBadgeSvg(c)))).toEqual([4, 3, 2, 1, 0]);
    for (const c of [1, 2, 3, 4, 5]) { const s = policeBadgeSvg(c); expect(s.startsWith('<svg')).toBe(true); expect(s).toContain('class="shield"'); }
  });
  it('is gold only for the most serious category', () => {
    expect(policeBadgeSvg(1)).toMatch(/#e0b43c/i);
    for (const c of [2, 3, 4, 5]) expect(policeBadgeSvg(c)).not.toMatch(/#e0b43c/i);
  });
});
