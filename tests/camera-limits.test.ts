import { describe, expect, it } from 'vitest';
import { focusLimits } from '../web/src/engine/camera.ts';
import { toX, toZ } from '../shared/geo.ts';
import { CITY } from '../shared/city.ts';

describe("where the camera's focus may go", () => {
  it("is the city's own bounds and a little more, not another city's", () => {
    const [x0, x1, z0, z1] = focusLimits(false), b = CITY.bounds;
    expect(x0).toBeCloseTo(toX(b.west) - 4000, 0); expect(x1).toBeCloseTo(toX(b.east) + 4000, 0);
    expect(z0).toBeCloseTo(toZ(b.north) - 4000, 0); expect(z1).toBeCloseTo(toZ(b.south) + 4000, 0);
  });
  it('reaches anything the city follows: an aircraft far out over the lake', () => {
    const [x0, x1, z0, z1] = focusLimits(true);
    expect(x0).toBeLessThanOrEqual(-100000); expect(x1).toBeGreaterThanOrEqual(100000); expect(z0).toBeLessThanOrEqual(-100000); expect(z1).toBeGreaterThanOrEqual(100000);
  });
});
