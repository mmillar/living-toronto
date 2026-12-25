import { describe, expect, it } from 'vitest';
import { carModels, jamMap, laneLine, policeBadgeSvg } from '../web/src/live/police-scene.ts';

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

describe('police cars at a call', () => {
  it('stand in the lane beside a street, 3.2 m off its centre line, either side', () => {
    const l = laneLine([[0, 0], [100, 0]], 3.2), r = laneLine([[0, 0], [100, 0]], -3.2);
    expect(l).toEqual([[0, 3.2], [100, 3.2]]); expect(r).toEqual([[0, -3.2], [100, -3.2]]);
    const bend = laneLine([[0, 0], [50, 0], [50, 50]], 2);
    expect(bend[1][0]).toBeCloseTo(48, 5); expect(bend[1][1]).toBeCloseTo(2, 5);   // the corner moves along both edges' normals
  });
  it('are Toronto Police cruisers (sedans and SUVs), or traffic scout cars for Highway Patrol', () => {
    expect(carModels(4, 'Division 14', 'a')).toHaveLength(4);
    expect(carModels(4, 'Division 14', 'a').every((m) => m === 'tpsSedan' || m === 'tpsSuv')).toBe(true);
    expect(new Set(Array.from({ length: 12 }, (_, i) => carModels(3, 'Division 51', 'k' + i)).flat()).size).toBe(2);
    expect(carModels(2, 'Highway Patrol', 'b')).toEqual(['tpsTraffic', 'tpsTraffic']);
    expect(carModels(3, 'Division 14', 'same')).toEqual(carModels(3, 'Division 14', 'same'));
  });
  it('slow the traffic round them, most at the call and fading out', () => {
    const m = jamMap([{ x: 0, z: 0, r: 100 }], { x0: -500, z0: -500, x1: 500, z1: 500 }, 100, 100), at = (x: number, z: number) => m[Math.floor((z + 500) / 10) * 100 + Math.floor((x + 500) / 10)];
    expect(at(0, 0)).toBeGreaterThan(230); expect(at(60, 0)).toBeGreaterThan(0); expect(at(60, 0)).toBeLessThan(at(0, 0)); expect(at(150, 0)).toBe(0);
  });
});

