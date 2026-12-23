import { describe, expect, it } from 'vitest';
import { parkedHidden } from '../web/src/live/fleet.ts';
import type { Entity } from '../shared/model.ts';
import { COAST_MS, Flight, FlightClock, FLIGHT_DELAY_MS, HEADING_TOLERANCE, type FlightFix } from '../web/src/live/flight.ts';

// heading 90 is east (+x); 0 is north (-z), as in the fleet: vx = sin(h)·v, vz = -cos(h)·v
const fix = (o: Partial<FlightFix> & { t: number }): FlightFix => ({ x: 0, z: 0, y: 1000, hd: 90, v: 100, vr: 0, ...o });

describe('a flight drawn from its queue of reports', () => {
  it('is drawn thirty seconds behind the present, keeping enough reports to cover it', () => {
    expect(FLIGHT_DELAY_MS).toBe(30_000);
    const f = new Flight(); for (let i = 0; i < 30; i++) f.push(fix({ t: i * 4000, x: i * 400 }));
    expect(f.fixes.length * 4000).toBeGreaterThan(FLIGHT_DELAY_MS + 10_000);
  });

  it('passes through every report', () => {
    const f = new Flight();
    f.push(fix({ t: 0, x: 0 })); f.push(fix({ t: 5000, x: 500 })); f.push(fix({ t: 10000, x: 1000 }));
    for (const [t, x] of [[0, 0], [5000, 500], [10000, 1000]]) { const p = f.at(t)!; expect(p.x).toBeCloseTo(x, 3); expect(p.z).toBeCloseTo(0, 3); }
  });

  it('keeps the reports in time order, once each, and only the last sixteen', () => {
    const f = new Flight();
    for (const t of [5000, 0, 10000, 5000]) f.push(fix({ t, x: t / 10 }));
    expect(f.fixes.map((g) => g.t)).toEqual([0, 5000, 10000]);
    for (let i = 3; i < 30; i++) f.push(fix({ t: i * 5000, x: i * 500 }));
    expect(f.fixes.length).toBe(16);
    expect(f.fixes[0].t).toBe(14 * 5000);
  });

  it('turns smoothly from one heading to the next, never snapping', () => {
    // a right turn on a circle of 1.5 km at 100 m/s, reported every 5 s with true headings
    const f = new Flight(), R = 1500, w = 100 / R;
    for (let i = 0; i < 8; i++) { const a = i * 5 * w; f.push(fix({ t: i * 5000, x: R * Math.sin(a), z: -R * Math.cos(a) + R, hd: ((a * 180) / Math.PI + 90) % 360 })); }
    let last = f.at(5000)!.hd;
    for (let t = 5100; t <= 30000; t += 100) {
      const h = f.at(t)!.hd, step = ((((h - last) % 360) + 540) % 360) - 180;
      expect(step).toBeGreaterThanOrEqual(-0.2);   // turning one way only
      expect(step).toBeLessThan(1);                // about 0.38° in a tenth of a second at this rate
      last = h;
    }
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

  it('points halfway between its way and its reported heading when they are within 15° of each other', () => {
    expect(HEADING_TOLERANCE).toBe(15);
    // flying due east (90°), every report says 100°
    const f = new Flight(); for (let i = 0; i < 6; i++) f.push(fix({ t: i * 5000, x: i * 500, hd: 100 }));
    for (const t of [5000, 10000, 15000, 20000]) expect(f.at(t)!.hd).toBeCloseTo(95, 0);
  });

  it('trusts its way over a reported heading more than 15° off it', () => {
    const f = new Flight(); for (let i = 0; i < 6; i++) f.push(fix({ t: i * 5000, x: i * 500, hd: 106 }));
    for (const t of [5000, 10000, 15000, 20000]) expect(f.at(t)!.hd).toBeCloseTo(90, 0);
  });

  it('weighs the newest report the same way, against the way from the one before', () => {
    const g = new Flight(); g.push(fix({ t: 0, x: 0, hd: 90 })); g.push(fix({ t: 5000, x: 500, hd: 80 }));
    expect(g.at(5000)!.hd).toBeCloseTo(85, 0);
    const h = new Flight(); h.push(fix({ t: 0, x: 0, hd: 90 })); h.push(fix({ t: 5000, x: 500, hd: 60 }));
    expect(h.at(5000)!.hd).toBeCloseTo(90, 0);
  });

  it('takes its orientation from the reports around it, not the heading each one reports', () => {
    // a steady left turn on a circle of 3 km, reported every 5 s, with headings that are all wrong by 20°
    const f = new Flight(), R = 3000, w = 100 / R;
    for (let i = 0; i < 12; i++) { const a = i * 5 * w; f.push(fix({ t: i * 5000, x: R * Math.sin(a), z: -R * Math.cos(a) + R, hd: (((a * 180) / Math.PI + 90 + 20) % 360 + 360) % 360 })); }
    for (let t = 10000; t <= 45000; t += 2500) {
      const a = (t / 1000) * w, truth = ((((a * 180) / Math.PI + 90) % 360) + 360) % 360, h = f.at(t)!.hd;
      expect(Math.abs(((((h - truth) % 360) + 540) % 360) - 180)).toBeLessThan(2);
    }
  });

  it('evens out reports whose timing wobbles, so it flies at a steady speed', () => {
    // 150 m/s straight east, reported every 4 or 6 s, each report's time off by up to ±0.3 s
    const f = new Flight(), J = [0.3, -0.2, 0.25, -0.3, 0.1, -0.25, 0.3, -0.1, 0.2, -0.3, 0.15, -0.2];
    let t = 0; for (let i = 0; i < 12; i++) { f.push(fix({ t: (t + J[i]) * 1000, x: 150 * t, v: 150 })); t += i % 2 ? 6 : 4; }
    const v: number[] = []; for (let q = 10000; q < 45000; q += 500) v.push((f.at(q + 500)!.x - f.at(q)!.x) / 0.5);
    expect(Math.max(...v) - Math.min(...v)).toBeLessThan(15);   // within 5% of 150 m/s, where raw reports swing ±10%
  });

  it('keeps a clock that runs steadily however the server time it follows jitters', () => {
    const c = new FlightClock(); let t = c.tick(1_000_000, 16), prev = t;
    for (let i = 1; i < 600; i++) {
      const target = 1_000_000 + i * 16 + (i % 7 === 0 ? 180 : i % 5 === 0 ? -150 : 0);   // network jitter of up to 0.18 s
      t = c.tick(target, 16); const step = t - prev; prev = t;
      expect(step).toBeGreaterThan(16 * 0.94); expect(step).toBeLessThan(16 * 1.06);
    }
    expect(Math.abs(t - (1_000_000 + 599 * 16))).toBeLessThan(200);
    expect(c.tick(1_000_000 + 600 * 16 + 60_000, 16)).toBe(1_000_000 + 600 * 16 + 60_000);   // far off (a sleeping tab): jumps
  });

  it('keeps up with real time on a slow device, a few frames a second', () => {
    const c = new FlightClock(); let t = c.tick(0, 200);
    for (let i = 1; i <= 100; i++) t = c.tick(i * 200 + (i % 3 ? 60 : -60), 200);
    expect(Math.abs(t - 100 * 200)).toBeLessThan(100);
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

describe('parked planes', () => {
  const plane = (id: string, props: Record<string, unknown>): Entity => ({ id, kind: 'aircraft', source: 'aircraft', label: id, lat: 43.68, lon: -79.62, t: 0, basis: 'estimated', props });
  it('hides a parked plane while its live self is still drawn', () => {
    const parked = plane('parked:aircraft:x', { parked: true, live: 'aircraft:x' });
    expect(parkedHidden(parked, (id) => id === 'aircraft:x')).toBe(true);
    expect(parkedHidden(parked, () => false)).toBe(false);
    expect(parkedHidden(plane('aircraft:x', {}), () => true)).toBe(false);
  });
});
