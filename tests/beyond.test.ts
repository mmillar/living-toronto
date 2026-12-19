import { describe, expect, it } from 'vitest';
import { beyond } from '../web/src/engine/beyond.ts';

// a 20 km square map: a lake at 75 m along its south edge, land at 150 m elsewhere (Toronto's shape, roughly)
const box = { x0: -10000, z0: -10000, x1: 10000, z1: 10000 };
const height = (_x: number, z: number) => (z > 9000 ? 75 : 150);   // +z is south

describe('beyond the edge of the map', () => {
  const b = beyond(height, box, 500);

  it('takes the lowest edge for the water outside: the lake, not the sea', () => {
    expect(b.water).toBe(75);
  });

  it('carries land on outward at the edge’s own height, and leaves the lake to the water', () => {
    expect(b.positions.length % 9).toBe(0);   // triangles
    expect(b.positions.length).toBeGreaterThan(0);
    let south = 0, far = 0;
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i], y = b.positions[i + 1], z = b.positions[i + 2];
      expect(y).toBe(150);                                   // land only, at its height
      if (z > 10000 && Math.abs(x) < 8000) south++;          // nothing out over the lake
      if (Math.hypot(x, z) > 100000) far++;                  // reaches well past the horizon
    }
    expect(south).toBe(0); expect(far).toBeGreaterThan(0);
  });

  it('draws nothing for a map that is all water at its edge', () => {
    expect(beyond(() => 0, box, 500).positions.length).toBe(0);
  });
});
