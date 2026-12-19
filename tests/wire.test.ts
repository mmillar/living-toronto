import { describe, expect, it } from 'vitest';
import { wireGeometry, WIRE } from '../web/src/live/wire.ts';
import type { TracksFile } from '../web/src/live/rails.ts';

// one straight 100 m rail running east on ground that rises 1 m every 10 m
const NET: TracksFile = { v: 1, nodes: [[0, 0], [100, 0]], edges: [[0, 1, 0, 0, 0, 0, 100, 0]] };
const ground = (x: number) => x / 10;

describe('overhead wire', () => {
  const g = wireGeometry(NET, ground);
  it('hangs the contact wire 5.5 m over the rail, following the ground', () => {
    expect(g.wire.length % 6).toBe(0);
    for (let i = 0; i < g.wire.length; i += 3) expect(g.wire[i + 1]).toBeCloseTo(ground(g.wire[i]) + WIRE.height, 3);
    const xs = Array.from({ length: g.wire.length / 3 }, (_, i) => g.wire[i * 3]);
    expect(Math.min(...xs)).toBeCloseTo(0, 3); expect(Math.max(...xs)).toBeCloseTo(100, 3);
  });
  it('breaks long straight rails into short spans so the wire keeps to the ground', () => {
    expect(g.wire.length / 6).toBeGreaterThanOrEqual(100 / WIRE.span);
  });
  it('stands a pole every 35 m beside the rail, on the ground', () => {
    expect(g.poles.length / 3).toBe(3);                 // at 0, 35 and 70 m
    for (let i = 0; i < g.poles.length; i += 3) { expect(Math.abs(g.poles[i + 2])).toBeCloseTo(WIRE.offset, 3); expect(g.poles[i + 1]).toBeCloseTo(ground(g.poles[i]), 3); }
  });
  it('skips track in tunnels', () => {
    const t = wireGeometry({ ...NET, edges: [[0, 1, 0, 1, 0, 0, 100, 0]] }, ground);
    expect(t.wire.length + t.poles.length).toBe(0);
  });
});
