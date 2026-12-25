import { describe, expect, it } from 'vitest';
import { bandColour, outageIconSvg, pickBuildings, powerBox, rasterize, shadeCells } from '../web/src/live/outage-scene.ts';
import { fireIconSvg } from '../web/src/live/fire-scene.ts';

const ring: [number, number][] = [[0, 0], [100, 0], [100, 60], [0, 60]];   // a 100 m by 60 m area
const boxes: [number, number, number, number][] = [];
for (let x = 5; x < 200; x += 20) for (let z = 5; z < 60; z += 20) boxes.push([x, z, x + 8, z + 8]);   // a grid of buildings, half of them outside

describe('a power outage on the map', () => {
  it('puts a bolt on as many buildings inside its area as it has customers out', () => {
    const got = pickBuildings(boxes, ring, 7, 'o1');
    expect(got).toHaveLength(7);
    for (const b of got) { expect(b[0]).toBeLessThan(100); }
    expect(new Set(got.map((b) => b.join())).size).toBe(7);
  });
  it('picks the same buildings each time, but different ones for another outage', () => {
    expect(pickBuildings(boxes, ring, 5, 'o1')).toEqual(pickBuildings(boxes, ring, 5, 'o1'));
    expect(pickBuildings(boxes, ring, 5, 'o1')).not.toEqual(pickBuildings(boxes, ring, 5, 'o2'));
  });
  it('never picks more buildings than are inside, nor more than the cap', () => {
    expect(pickBuildings(boxes, ring, 5000, 'o1')).toHaveLength(15);   // 5 columns by 3 rows inside
    expect(pickBuildings(boxes, ring, 5000, 'o1', 4)).toHaveLength(4);
  });
  it('shades its area in 20 m cells that follow its outline', () => {
    const c = shadeCells(ring, 20);
    expect(c).toHaveLength(15);
    for (const [x, z] of c) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(100); expect(z).toBeGreaterThan(0); expect(z).toBeLessThan(60); }
  });
  it('is coloured by its size, as Toronto Hydro colours it', () => {
    expect([10, 300, 800, 3000, 9000].map(bandColour)).toEqual(['#01A75A', '#BF8808', '#A23DD9', '#007EA8', '#BE281E']);
  });
  it('puts up to a thousand bolts on one outage', () => {
    const many: [number, number, number, number][] = []; for (let x = 0; x < 1200; x++) many.push([x, 0, x + 0.5, 0.5]);
    expect(pickBuildings(many, [[-1, -1], [1300, -1], [1300, 2], [-1, 2]], 5000, 'big')).toHaveLength(1000);
  });
  it('marks its area on the map of where the power is out, which the lights at night read', () => {
    // a 1 km square map at 10 m a pixel, with the outage's 100 m by 60 m area in it
    const m = rasterize([ring], { x0: -500, z0: -500, x1: 500, z1: 500 }, 100, 100);
    expect(m).toHaveLength(10000);
    const at = (x: number, z: number) => m[Math.floor((z + 500) / 10) * 100 + Math.floor((x + 500) / 10)];
    expect(at(50, 30)).toBe(255); expect(at(5, 5)).toBe(255); expect(at(150, 30)).toBe(0); expect(at(-50, -50)).toBe(0);
    expect(m.reduce((a, v) => a + (v ? 1 : 0), 0)).toBe(60);   // 10 by 6 pixels
  });
  it('wears a lightning bolt icon the size of a fire\'s', () => {
    const svg = outageIconSvg(), size = (s: string) => [/width="(\d+)"/.exec(s)![1], /height="(\d+)"/.exec(s)![1]].map(Number);
    expect(svg.startsWith('<svg')).toBe(true); expect(svg).toContain('class="bolt"');
    expect(size(svg)[1]).toBe(size(fireIconSvg(0))[1]);   // the same height
  });
  it('maps the power out over only the outages\' areas, so a narrow one is still sharp', () => {
    const narrow: [number, number][] = [[0, 0], [300, 0], [300, 60], [0, 60]], far: [number, number][] = [[5000, 5000], [5100, 5000], [5100, 5100]];
    expect(powerBox([narrow], 50)).toEqual({ x0: -50, z0: -50, x1: 350, z1: 110 });
    expect(powerBox([narrow, far], 50)).toEqual({ x0: -50, z0: -50, x1: 5150, z1: 5150 });
    const m = rasterize([narrow], powerBox([narrow], 50), 1024, 1024);
    expect(m.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(200000);   // most of the map, not a handful of pixels
  });
});

