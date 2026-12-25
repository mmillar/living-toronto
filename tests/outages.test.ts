import { describe, expect, it } from 'vitest';
import { bandColour, pickBuildings, shadeCells } from '../web/src/live/outage-scene.ts';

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
});
