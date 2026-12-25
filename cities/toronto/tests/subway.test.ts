import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { departures, dayType, motionAt, plan, subwayTrains, type SubwayLine } from '../adapters/transit/_subway.ts';
import { localTime } from '../../../server/src/core/adapter.ts';

const FILE = new URL('../adapters/transit/subway.json', import.meta.url);
const LINES: SubwayLine[] = JSON.parse(readFileSync(FILE, 'utf8')).lines;
const at = (s: string) => localTime(s)!;   // Toronto local time → ms

describe('the TTC subway and light rail, simulated from their typical service', () => {
  it('is a small file of the five lines, each both ways', () => {
    expect(statSync(FILE).size).toBeLessThan(100_000);
    expect(LINES.map((l) => l.id)).toEqual(['1', '2', '4', '5', '6']);
    expect(LINES.map((l) => l.kind ?? 'subway')).toEqual(['subway', 'subway', 'subway', 'lightrail', 'lightrail']);
    expect(LINES[0].dirs.map((d) => d.stations.length)).toEqual([38, 38]);
    expect(LINES[1].dirs.map((d) => d.to).sort()).toEqual(['Kennedy Station', 'Kipling Station']);
  });

  it('spreads each hour’s trains evenly through it', () => {
    const c = Array(28).fill(0); c[8] = 4;
    expect(departures(c)).toEqual([8 * 3600 + 450, 8 * 3600 + 1350, 8 * 3600 + 2250, 8 * 3600 + 3150]);
  });

  const D = { to: 'B', kmh: 36, line: [], stations: [['A', 0], ['M', 1000], ['Union Station', 2000], ['N', 3000], ['B', 4000]], departures: {} } as any;
  it('takes as long end to end as the timetable says, waiting longer at interchanges and not at the ends', () => {
    const P = plan(D), S = P.stops;
    expect(S[S.length - 1].arr).toBeCloseTo(400, 3);   // 4 km at 36 km/h, the stops included
    expect(S.map((x) => Math.round(x.dep - x.arr))).toEqual([0, 25, 40, 25, 0]);
  });
  it('pulls away slowly, cruises, and brakes to a stop at each platform', () => {
    const P = plan(D), S = P.stops, dep = S[0].dep;
    const first = motionAt(P, dep + 2)!.d, cruise = P.v * 2;
    expect(first).toBeGreaterThan(0); expect(first).toBeLessThan(cruise * 0.6);   // speeding up, not at cruise yet
    expect(motionAt(P, S[1].arr - 0.5)!.speed).toBeLessThan(1);   // nearly stopped just before the platform
    expect(motionAt(P, S[1].arr + 1)).toMatchObject({ d: 1000, stopped: true, speed: 0 });
    let last = -1; for (let t = 0; t <= S[S.length - 1].arr; t += 0.5) { const m = motionAt(P, t)!; expect(m.d).toBeGreaterThanOrEqual(last - 1e-6); last = m.d; }
    expect(motionAt(P, S[S.length - 1].arr)!.d).toBeCloseTo(4000, 3);
  });
  it('cruises at a believable speed, within the limit for its kind', () => {
    const L1 = plan(LINES[0].dirs[0]), L5 = plan(LINES[3].dirs[0], 'lightrail');
    expect(L1.v * 3.6).toBeGreaterThan(35); expect(L1.v * 3.6).toBeLessThanOrEqual(80);
    expect(L5.v * 3.6).toBeLessThanOrEqual(60);
    const S = L1.stops, d = LINES[0].dirs[0]; expect(S[S.length - 1].arr).toBeCloseTo((d.stations[d.stations.length - 1][1] - d.stations[0][1]) / (d.kmh / 3.6), 0);
  });

  it('uses weekday, Saturday or Sunday service, and Sunday service on Christmas and New Year’s Day', () => {
    expect(dayType('20261216')).toBe('weekday'); expect(dayType('20261219')).toBe('saturday'); expect(dayType('20261220')).toBe('sunday');
    expect(dayType('20261225')).toBe('sunday'); expect(dayType('20270101')).toBe('sunday');
  });

  it('has trains on every line in the weekday rush, near their lines, marked simulated', () => {
    const T = subwayTrains(LINES, at('2026-12-16 08:30'));
    for (const id of ['1', '2', '4']) expect(T.filter((t) => t.props.route === id).length).toBeGreaterThan(id === '4' ? 2 : 30);
    for (const t of T) { expect(t).toMatchObject({ kind: ['5', '6'].includes(String(t.props.route)) ? 'lightrail' : 'subway', basis: 'simulated', source: 'subway-ttc' }); expect(t.lat).toBeGreaterThan(43.6); expect(t.lat).toBeLessThan(43.8); }
  });

  it('keeps each train’s id from one moment to the next, moving it on', () => {
    const a = subwayTrains(LINES, at('2026-12-16 12:00')), b = new Map(subwayTrains(LINES, at('2026-12-16 12:00') + 5000).map((t) => [t.id, t]));
    const moved = a.filter((t) => b.has(t.id) && (b.get(t.id)!.lat !== t.lat || b.get(t.id)!.lon !== t.lon));
    expect(moved.length).toBeGreaterThan(a.length * 0.5);
  });

  it('has no trains overnight, nor before 8 on a Sunday', () => {
    expect(subwayTrains(LINES, at('2026-12-16 03:30'))).toEqual([]);
    expect(subwayTrains(LINES, at('2026-12-20 07:00'))).toEqual([]);
    expect(subwayTrains(LINES, at('2026-12-20 09:00')).length).toBeGreaterThan(20);
  });

  it('runs a Saturday night’s last trains past midnight on Saturday’s service', () => {
    expect(subwayTrains(LINES, at('2026-12-20 01:00')).length).toBeGreaterThan(0);
  });

  it('runs Lines 5 and 6 as light rail, on weekdays and weekends', () => {
    for (const when of ['2026-12-16 08:30', '2026-12-20 13:00']) {
      const T = subwayTrains(LINES, at(when));
      for (const id of ['5', '6']) {
        const L = T.filter((t) => t.props.route === id);
        expect(L.length, `${id} ${when}`).toBeGreaterThan(3);
        for (const t of L) expect(t.kind).toBe('lightrail');
      }
    }
  });
});
