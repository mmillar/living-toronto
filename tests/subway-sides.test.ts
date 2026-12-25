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
