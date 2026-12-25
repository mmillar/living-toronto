import type { Entity } from '../../../../shared/model.ts';
import { pointAt, serviceDays, type Stop } from '../../../../server/src/adapters/transit/_schedule.ts';

/**
 * The TTC subway and light rail (Lines 5 and 6), simulated: the TTC publishes no live positions for them. Trains leave each terminal as often as the
 * timetable has them in that hour, spread evenly through it. Between stations a train speeds up, cruises and brakes to a
 * stop at the platform (ACCEL each way), waiting DWELL seconds at each station between the ends, longer at the big
 * interchanges; its cruising speed is the one that makes the whole run take as long as the timetable's average speed says
 * (within the limit for a subway or light rail). subway.json holds each line's way, stations, speed and trains per hour
 * (bake/subway.py makes it from the TTC timetable). Every train is marked "simulated".
 */
export const DWELL = 25, DWELL_INTERCHANGE = 40, ACCEL = 1.0;
/** the stations where lines meet, where trains wait longer */
const INTERCHANGE = /^(Union|St George|Spadina|Bloor-Yonge|Sheppard-Yonge|Kennedy|Eglinton|Cedarvale|Finch West|Science Centre|Don Mills)\b/;
/** cruising speed limits, m/s: 80 km/h underground, 60 km/h for light rail partly in the street */
const LIMIT = { subway: 80 / 3.6, lightrail: 60 / 3.6 };
export type DayType = 'weekday' | 'saturday' | 'sunday';
export interface SubwayDir { to: string; kmh: number; line: [number, number][]; stations: [string, number][]; departures: Record<DayType, number[]> }
export interface SubwayLine { id: string; name: string; color: string; /** light rail (Lines 5 and 6); subway when not given */ kind?: 'subway' | 'lightrail'; dirs: SubwayDir[] }

/** Departure times (seconds after the service day's midnight) from trains per hour, spread evenly through each hour. */
export function departures(perHour: number[]): number[] {
  const out: number[] = [];
  perHour.forEach((n, h) => { for (let i = 0; i < n; i++) out.push(h * 3600 + ((i + 0.5) * 3600) / n); });
  return out;
}

/** The time to cover D metres from a stop to a stop, speeding up and braking at a, cruising at v when there is room. */
const legTime = (D: number, v: number, a: number) => (D >= (v * v) / a ? D / v + v / a : 2 * Math.sqrt(D / a));

export interface Plan { stops: Stop[]; /** cruising speed, m/s */ v: number; a: number }
/** A run from the first station to the last: each leg speeding up, cruising and braking, a wait at each station between
 *  the ends (longer at interchanges), and a cruising speed that makes the whole run take as long as the line's average
 *  speed says. */
export function plan(d: SubwayDir, kind: 'subway' | 'lightrail' = 'subway'): Plan {
  const st = d.stations, total = (st[st.length - 1][1] - st[0][1]) / (d.kmh / 3.6), a = ACCEL;
  const wait: number[] = st.map(([n], i) => (i === 0 || i === st.length - 1 ? 0 : INTERCHANGE.test(n) ? DWELL_INTERCHANGE : DWELL));
  const legs = st.slice(1).map(([, m], i) => m - st[i][1]), moving = Math.max(total - wait.reduce((x, y) => x + y, 0), total * 0.5);
  const time = (v: number) => legs.reduce((t, D) => t + legTime(D, v, a), 0);
  let lo = 1, hi = LIMIT[kind]; if (time(hi) < moving) for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (time(m) > moving) lo = m; else hi = m; }
  const v = hi, stops: Stop[] = []; let t = 0;
  st.forEach(([, m], i) => { if (i) t += legTime(legs[i - 1], v, a); stops.push({ arr: t, dep: t + wait[i], d: m - st[0][1] }); t += wait[i]; });
  return { stops, v, a };
}

/** Where a train is t seconds into its run: metres along it, the next station, whether it stands at a platform, its speed. */
export function motionAt(P: Plan, t: number): { d: number; next: number; stopped: boolean; speed: number } | undefined {
  const S = P.stops, a = P.a; if (!S.length || t < S[0].dep - 1e-9 || t > S[S.length - 1].arr + 1e-9) return undefined;
  for (let i = 0; i < S.length; i++) {
    if (t >= S[i].arr && t <= S[i].dep) return { d: S[i].d, next: Math.min(i + 1, S.length - 1), stopped: true, speed: 0 };
    if (i + 1 < S.length && t > S[i].dep && t < S[i + 1].arr) {
      const D = S[i + 1].d - S[i].d, T = S[i + 1].arr - S[i].dep, tau = t - S[i].dep, top = Math.min(P.v, Math.sqrt(a * D)), ta = top / a;
      const along = tau < ta ? 0.5 * a * tau * tau : tau > T - ta ? D - 0.5 * a * (T - tau) ** 2 : 0.5 * a * ta * ta + top * (tau - ta);
      const speed = tau < ta ? a * tau : tau > T - ta ? a * (T - tau) : top;
      return { d: S[i].d + Math.min(D, Math.max(0, along)), next: i + 1, stopped: false, speed };
    }
  }
  return { d: S[S.length - 1].d, next: S.length - 1, stopped: true, speed: 0 };
}

/** The service a date (YYYYMMDD) runs: Sunday service on Christmas and New Year's Day. */
export function dayType(ymd: string): DayType {
  if (ymd.endsWith('1225') || ymd.endsWith('0101')) return 'sunday';
  const w = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay();
  return w === 0 ? 'sunday' : w === 6 ? 'saturday' : 'weekday';
}

const NOTE = 'Simulated: the TTC publishes no live positions for its subway and light rail, so trains run at the timetable’s frequency and average speed.';
const prepared = new WeakMap<SubwayDir, { plan: Plan; stops: Stop[]; line: [number, number][]; cum: number[]; deps: Partial<Record<DayType, number[]>> }>();
function prep(d: SubwayDir, kind: 'subway' | 'lightrail' = 'subway') {
  let p = prepared.get(d);
  if (!p) {
    const cum = [0], R = Math.PI / 180;
    for (let i = 1; i < d.line.length; i++) { const a = d.line[i - 1], b = d.line[i], x = (b[1] - a[1]) * R * Math.cos(((a[0] + b[0]) / 2) * R); cum.push(cum[i - 1] + Math.hypot(x, (b[0] - a[0]) * R) * 6371e3); }
    const pl = plan(d, kind); p = { plan: pl, stops: pl.stops, line: d.line, cum, deps: {} }; prepared.set(d, p);
  }
  return p;
}

/** Every simulated train running at `now` (ms). */
export function subwayTrains(lines: SubwayLine[], now: number): Entity[] {
  const out: Entity[] = [];
  for (const { day, ref } of serviceDays(now)) {
    const type = dayType(day), t = (now - ref) / 1000;
    for (const L of lines) L.dirs.forEach((d, k) => {
      const p = prep(d, L.kind ?? 'subway'), deps = (p.deps[type] ??= departures(d.departures[type] ?? [])), end = p.stops[p.stops.length - 1].arr;
      deps.forEach((dep, n) => {
        if (t < dep || t > dep + end) return;
        const at = motionAt(p.plan, t - dep); if (!at) return;
        const q = pointAt(p, d.stations[0][1] + at.d);
        out.push({
          id: `subway-ttc:${L.id}-${k}-${day}-${n}`, kind: L.kind ?? 'subway', source: 'subway-ttc', basis: 'simulated', label: L.name,
          lat: q.lat, lon: q.lon, heading: q.heading, speed: Math.round(at.speed * 10) / 10, t: now, expires: now + 60e3,
          props: { route: L.id, routeName: L.name, color: L.color, agency: 'TTC', to: d.to, next: at.stopped ? undefined : d.stations[at.next][0], status: at.stopped ? 'stopped' : 'moving', note: NOTE },
        });
      });
    });
  }
  return out;
}
