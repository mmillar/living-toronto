import { describe, expect, it } from 'vitest';
import { ease, Replay, TrackNet, type Fix, type TracksFile } from '../web/src/live/rails.ts';

// A small network in the client's frame (x east, z south): an eastbound rail at z = 2 and a westbound one at z = -2
// (right-hand running), a curve leaving the eastbound rail at x = 100 to run south, a north-south track crossing both
// rails at x = 50 with no connection (a diamond), and a loop joining the rails at x = 200.
const arc = (cx: number, cz: number, r: number, a0: number, a1: number, n = 24) =>
  Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1); return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; });
const flat = (pts: number[][]) => pts.flat();
const NODES = [[-50, 2], [50, 2], [100, 2], [200, 2], [200, -2], [-50, -2], [50, -60], [50, 60], [50, -2], [115, 100]];
const E = (a: number, b: number, oneway: number, pts: number[][]) => [a, b, oneway, 0, ...flat(pts)];
const NET: TracksFile = {
  v: 1, nodes: NODES as [number, number][],
  edges: [
    E(0, 1, 1, [[-50, 2], [50, 2]]), E(1, 2, 1, [[50, 2], [100, 2]]), E(2, 3, 1, [[100, 2], [200, 2]]),
    E(3, 4, 0, arc(200, 0, 2, Math.PI / 2, -Math.PI / 2)),
    E(4, 8, 1, [[200, -2], [50, -2]]), E(8, 5, 1, [[50, -2], [-50, -2]]),
    E(6, 8, 0, [[50, -60], [50, -2]]), E(8, 1, 0, [[50, -2], [50, 2]]), E(1, 7, 0, [[50, 2], [50, 60]]),
    E(2, 9, 0, [...arc(100, 17, 15, -Math.PI / 2, 0), [115, 100]]),
  ],
};
const net = new TrackNet(NET);
const EAST = 90, NORTH = 0, SOUTH = 180, WEST = 270;
const fix = (t: number, x: number, z: number, hd?: number, stopped = false): Fix => ({ t, x, z, hd, stopped });
// a fixed, repeatable ±3 m jitter
const jit = (i: number) => (((i * 7919) % 13) / 12) * 6 - 3;

describe('TrackNet.snap', () => {
  it('keeps noisy eastbound reports on the eastbound rail of a double track', () => {
    for (let i = 0; i < 20; i++) {
      const s = net.snap(i * 4.5, 2 + jit(i), EAST)!;
      expect(s, `report ${i}`).not.toBeNull();
      expect(net.at(s).z, `report ${i}`).toBeCloseTo(2, 3);
    }
  });
  it('finds a rail in the middle of a long straight stretch', () => {
    const long = new TrackNet({ v: 1, nodes: [[0, 0], [1000, 0]], edges: [[0, 1, 0, 0, 0, 0, 1000, 0]] });
    expect(long.snap(500, 3, EAST)).not.toBeNull();
  });
  it('finds nothing farther than 25 m from every rail', () => {
    expect(net.snap(-20, 40, EAST)).toBeNull();
  });
});

describe('TrackNet.route', () => {
  it('follows the curve', () => {
    const p = net.route(net.snap(80, 2, EAST)!, net.snap(115, 60, SOUTH)!, 1000)!;
    expect(p).not.toBeNull();
    const want = 20 + (15 * Math.PI) / 2 + 43;
    expect(Math.abs(p.len - want) / want).toBeLessThan(0.02);
  });
  it('does not turn at a diamond crossing', () => {
    expect(net.route(net.snap(30, 2, EAST)!, net.snap(50, -40, NORTH)!, 1000)).toBeNull();
  });
  it('turns back round a loop', () => {
    const p = net.route(net.snap(180, 2, EAST)!, net.snap(180, -2, WEST)!, 1000)!;
    expect(p).not.toBeNull();
    expect(Math.abs(p.len - (40 + 2 * Math.PI)) / (40 + 2 * Math.PI)).toBeLessThan(0.03);
  });
});

describe('ease', () => {
  it('is exact at both ends whatever the car was doing', () => {
    for (const a of [false, true]) for (const b of [false, true]) { expect(ease(0, a, b)).toBe(0); expect(ease(1, a, b)).toBe(1); }
  });
  it('is even when the car was moving at both ends', () => { expect(ease(0.5, false, false)).toBe(0.5); });
  it('starts slowly from rest and ends slowly into rest', () => {
    expect(ease(0.1, true, false)).toBeLessThan(0.1);
    expect(ease(0.9, false, true)).toBeGreaterThan(0.9);
  });
});

describe('Replay', () => {
  const pos = (r: Replay, t: number) => { const a = r.at(t, net)!; if ('x' in a) return a; const o = { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 }; a.path.at(a.s, o); return o; };
  it('shows nothing before it has two reports', () => {
    const r = new Replay(); expect(r.at(0, net)).toBeNull(); r.push(fix(0, 0, 2, EAST)); expect(r.at(0, net)).toBeNull();
  });
  it('is exactly at each report at its time, and between them in between', () => {
    const r = new Replay(); r.push(fix(0, 0, 2, EAST)); r.push(fix(10000, 80, 2, EAST));
    expect(pos(r, 0).x).toBeCloseTo(0, 2); expect(pos(r, 10000).x).toBeCloseTo(80, 2); expect(pos(r, 5000).x).toBeCloseTo(40, 2);
  });
  it('holds at the last report once the replay reaches it', () => {
    const r = new Replay(); r.push(fix(0, 0, 2, EAST)); r.push(fix(10000, 80, 2, EAST));
    expect(pos(r, 60000).x).toBeCloseTo(80, 2); expect(r.ended(60000)).toBe(true); expect(r.ended(5000)).toBe(false);
  });
  it('keeps reports in time order and ignores repeats', () => {
    const r = new Replay(); r.push(fix(10000, 80, 2, EAST)); r.push(fix(0, 0, 2, EAST)); r.push(fix(10000, 80, 2, EAST));
    expect(r.fixes.map((f) => f.t)).toEqual([0, 10000]);
  });
  it('takes the time a report was made over the time a recording saw the same place', () => {
    const r = new Replay(); r.push({ ...fix(110000, 0, 2, EAST), recorded: true }); r.push(fix(100000, 0, 2, EAST)); r.push(fix(130000, 40, 2, EAST));
    expect(r.fixes.map((f) => f.t)).toEqual([100000, 130000]);
  });
  it('keeps two real reports from the same place: the car was waiting', () => {
    const r = new Replay(); r.push(fix(100000, 0, 2, EAST, true)); r.push(fix(125000, 0, 2, EAST, true));
    expect(r.fixes.map((f) => f.t)).toEqual([100000, 125000]);
  });
  it('holds and then jumps where the track offers no way between two reports', () => {
    const r = new Replay(); r.push(fix(0, 30, 2, EAST)); r.push(fix(10000, 50, -40, NORTH));
    expect(pos(r, 5000).x).toBeCloseTo(30, 1); expect(pos(r, 5000).z).toBeCloseTo(2, 1);
  });
  it('moves in a straight line, off the rails, only where there are no rails', () => {
    const r = new Replay(); r.push(fix(0, -20, 40, EAST)); r.push(fix(10000, 0, 40, EAST));
    const a = r.at(5000, net)!; expect('x' in a && a.x).toBeCloseTo(-10, 2);
  });
});

describe('review fixes', () => {
  const STRAIGHT: TracksFile = { v: 1, nodes: [[0, 0], [1500, 0]], edges: [[0, 1, 0, 0, 0, 0, 1500, 0]] };
  const line = new TrackNet(STRAIGHT);
  const place = (r: Replay, t: number, n: TrackNet) => { const a = r.at(t, n)!; if ('x' in a) return a; const o = { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 }; a.path.at(a.s, o); return o; };
  // a ring of two half-circles, radius 50, centre (0, 0): a car can go right round it
  const half = (a0: number) => Array.from({ length: 40 }, (_, i) => { const a = a0 + (Math.PI * i) / 39; return [50 * Math.cos(a), 50 * Math.sin(a)]; });
  const RING = new TrackNet({ v: 1, nodes: [[50, 0], [-50, 0]], edges: [[0, 1, 1, 0, ...half(0).flat()], [1, 0, 1, 0, ...half(Math.PI).flat()]] });

  it('stands still when a stopped car\'s position drifts back a few metres', () => {
    // on a ring there is a way back round, which must not be taken for a few metres of drift
    const a = RING.snap(50 * Math.cos(0.6), 50 * Math.sin(0.6))!, b = RING.snap(50 * Math.cos(0.52), 50 * Math.sin(0.52))!;
    const p = RING.route(a, b, 1000)!;
    expect(p.len).toBeLessThan(1);
  });
  it('goes right round when the way to a place behind is a whole lap', () => {
    const a = RING.snap(50 * Math.cos(0.6), 50 * Math.sin(0.6))!, b = RING.snap(50 * Math.cos(0.1), 50 * Math.sin(0.1))!;
    const p = RING.route(a, b, 1000)!;
    expect(p).not.toBeNull();
    expect(p.len).toBeGreaterThan(2 * Math.PI * 50 * 0.85);
  });
  it('replays a late report into a full buffer', () => {
    const r = new Replay();
    for (let s = 0; s <= 360; s += 30) if (s !== 300) r.push(fix(s * 1000, s * (10 / 3), 0, EAST));
    expect(place(r, 285000, line).x).toBeCloseTo(950, 0);
    r.push(fix(300000, 1050, 0, EAST));
    expect(place(r, 285000, line).x).toBeCloseTo(975, 0);
  });
  it('keeps to the rails through a single GPS spike', () => {
    const r = new Replay(); r.push(fix(0, 0, 0, EAST)); r.push(fix(10000, 400, 60, EAST)); r.push(fix(20000, 800, 0, EAST));
    const p = place(r, 10000, line); expect(Math.abs(p.z)).toBeLessThan(0.01); expect(p.x).toBeCloseTo(400, 0);
  });
  it('matches a live report to its recorded copy despite the recording\'s rounding', () => {
    const r = new Replay(); r.push({ ...fix(110000, 0, 2, EAST), recorded: true }); r.push(fix(100000, 1.0, 2.6, EAST));
    expect(r.fixes.map((f) => f.t)).toEqual([100000]);
  });
});
