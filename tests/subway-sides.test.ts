import { describe, expect, it } from 'vitest';
import { sideOffset } from '../web/src/live/path.ts';

describe('subway trains on a shared line', () => {
  it('keep to the right of their way of travel, so trains going opposite ways pass each other', () => {
    // x is east and z south: a train heading north along a line drawn northward keeps east of it
    const [nx, nz] = sideOffset(0, -1, 1, 1.85); expect(nx).toBeCloseTo(1.85, 6); expect(nz).toBeCloseTo(0, 6);
    // the same line travelled the other way (south): west of it
    const [sx, sz] = sideOffset(0, -1, -1, 1.85); expect(sx).toBeCloseTo(-1.85, 6); expect(sz).toBeCloseTo(0, 6);
    // heading east: south of the line
    const [ex, ez] = sideOffset(1, 0, 1, 1.85); expect(ex).toBeCloseTo(0, 6); expect(ez).toBeCloseTo(1.85, 6);
  });
});

import { Path, trainPoints } from '../web/src/live/path.ts';
describe('clicking a train', () => {
  it('can land anywhere along it, front to back, not only on its front', () => {
    const p = new Path(Float32Array.from([0, 0, -1, 0, 1000, 0, -1, 0]));   // a straight track along x
    const pts = trainPoints(p, 500, 1, 140, 15);   // a 140 m train, its front at 500 m, heading the way the track runs
    expect(pts[0]).toEqual([500, 0]); expect(pts[pts.length - 1]).toEqual([360, 0]);
    for (let i = 1; i < pts.length; i++) expect(pts[i - 1][0] - pts[i][0]).toBeLessThanOrEqual(15);
    expect(trainPoints(p, 500, -1, 140, 15).at(-1)).toEqual([640, 0]);   // heading the other way, it trails the other way
  });
});
