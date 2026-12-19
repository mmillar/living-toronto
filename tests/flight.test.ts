import { describe, expect, it } from 'vitest';
import { COAST_MS, Flight, FLIGHT_DELAY_MS, type FlightFix } from '../web/src/live/flight.ts';

// heading 90 is east (+x); 0 is north (-z), as in the fleet: vx = sin(h)·v, vz = -cos(h)·v
const fix = (o: Partial<FlightFix> & { t: number }): FlightFix => ({ x: 0, z: 0, y: 1000, hd: 90, v: 100, vr: 0, ...o });

describe('a flight drawn from its queue of reports', () => {
  it('is drawn ten seconds behind the present', () => {
    expect(FLIGHT_DELAY_MS).toBe(10_000);
  });

  it('passes through every report', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0 })); f.push(fix({ t: 5000, x: 500 })); f.push(fix({ t: 10000, x: 1000 }));
    for (const [t, x] of [[0, 0], [5000, 500], [10000, 1000]]) { const p = f.at(t)!; expect(p.x).toBeCloseTo(x, 3); expect(p.z).toBeCloseTo(0, 3); }
  });

  it('keeps the reports in time order, once each, and only the last eight', () => {
    const f = new Flight();
    for (const t of [5000, 0, 10000, 5000]) f.push(fix({ t, x: t / 10 }));
    expect(f.fixes.map((g) => g.t)).toEqual([0, 5000, 10000]);
    for (let i = 3; i < 20; i++) f.push(fix({ t: i * 5000, x: i * 500 }));
    expect(f.fixes.length).toBe(8);
    expect(f.fixes[0].t).toBe(12 * 5000);
  });

  it('turns smoothly from one heading to the next, never snapping', () => {
    // a quarter turn from east to south, 5 s apart, at 100 m/s
    const f = new Flight();
    f.push(fix({ t: 0, x: 0, z: 0, hd: 90 })); f.push(fix({ t: 5000, x: 320, z: 320, hd: 180 }));
    let last = f.at(0)!.hd; expect(last).toBeCloseTo(90, 0);
    for (let t = 100; t <= 5000; t += 100) {
      const h = f.at(t)!.hd, step = ((((h - last) % 360) + 540) % 360) - 180;
      expect(step).toBeGreaterThanOrEqual(-0.5);   // turning one way only
      expect(step).toBeLessThan(5);                // no more than 5° in a tenth of a second
      last = h;
    }
    expect(last).toBeCloseTo(180, 0);
  });

  it('moves smoothly: its speed between reports never jumps', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0, hd: 90 })); f.push(fix({ t: 5000, x: 500, z: 40, hd: 100 })); f.push(fix({ t: 10000, x: 990, z: 120, hd: 95 }));
    let prev = f.at(0)!, pv = -1;
    for (let t = 50; t <= 10000; t += 50) {
      const p = f.at(t)!, v = Math.hypot(p.x - prev.x, p.z - prev.z) / 0.05;
      if (pv >= 0) expect(Math.abs(v - pv)).toBeLessThan(6);
      pv = v; prev = p;
    }
  });

  it('follows where it went when a heading contradicts it', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0, hd: 270 })); f.push(fix({ t: 5000, x: 500, hd: 270 }));   // headings say west, it moved east
    for (let t = 0; t <= 5000; t += 250) expect(f.at(t)!.x).toBeGreaterThanOrEqual(-1);
  });

  it('carries on along its course when the reports stop, and turns less and less', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0, hd: 90, vr: 5 })); f.push(fix({ t: 5000, x: 500, hd: 90, vr: 5 }));
    const p = f.at(25000)!;
    expect(p.x).toBeCloseTo(2500, 0); expect(p.z).toBeCloseTo(0, 3); expect(p.y).toBeCloseTo(1000 + 5 * 20, 3); expect(p.coast).toBeCloseTo(20000, 0);
    // turning at 3°/s when the feed stops: the turn eases out instead of circling
    const g = new Flight();
    g.push(fix({ t: 0, hd: 75 })); g.push(fix({ t: 5000, x: 480, z: -60, hd: 90 }));
    const h1 = g.at(15000)!.hd, h2 = g.at(65000)!.hd;
    expect(h1).toBeGreaterThan(90); expect(h2 - h1).toBeLessThan(h1 - 90 + 60); expect(h2).toBeLessThan(180);
  });

  it(`stops coasting ${COAST_MS / 1000} s after the last report`, () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0 })); f.push(fix({ t: 5000, x: 500 }));
    expect(f.at(5000 + COAST_MS + 30000)!.x).toBeCloseTo(f.at(5000 + COAST_MS)!.x, 3);
  });

  it('moves back along its first course before its second report, so a new plane is already flying', () => {
    const f = new Flight(); f.push(fix({ t: 10000, x: 1000 }));
    expect(f.at(5000)!.x).toBeCloseTo(500, 3);
  });

  it('starts over after a jump no aircraft could make', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0 })); f.push(fix({ t: 5000, x: 500 })); f.push(fix({ t: 10000, x: 90000 }));
    expect(f.fixes.map((g) => g.x)).toEqual([90000]);
  });

  it('stays on the ground between two reports on the ground', () => {
    const f = new Flight();
    f.push(fix({ t: 0, y: -2, v: 8, hd: 90 })); f.push(fix({ t: 5000, x: 40, y: -2, v: 8, hd: 90 }));
    expect(f.at(2500)!.y).toBe(-2);
  });
});
