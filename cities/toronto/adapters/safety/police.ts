import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { snapToExpressway, streetsNear } from '../emergency/fire.ts';

/**
 * Toronto Police calls for service, from the service's public map of calls (the last few hours), shown as one of five
 * general categories with a typical number of cars. The kind of call leaves the server only for kinds on a short list
 * that are neither distressing nor personal (collisions, thefts, fire alarms and the like); the rest show only their category. The two most
 * serious categories are also moved to the middle of a 250 m square, without their cross streets, so a call cannot be
 * tied to a building.
 *
 * The feed gives no end time, so how long a call lasts is simulated from what the feed shows: a call that leaves it
 * while newer calls are still listed has closed, and its length is kept for its category (one that only ages out of
 * the feed's few-hour window is not: its length is unknown). Each call then lasts a length drawn from those measured
 * for its category (a starting guess until 15 are), the same for it each time, and leaves the map then or when it
 * leaves the feed, whichever is first. Over the second half of a call its cars leave one by one.
 */
const URL_ = 'https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/C4S_Public_NoGO/FeatureServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json';
const CELL = 250, ENOUGH = 15, KEEP = 400, LOOKED = 6 * 60e3;
/** the starting guess for each category's typical length, in minutes, until enough calls are measured */
const GUESS = [90, 75, 60, 45, 35];

export const CATEGORIES = [
  { name: 'Urgent risk to public safety', cars: 5 },
  { name: 'Person at risk', cars: 4 },
  { name: 'Property at risk', cars: 3 },
  { name: 'Road safety', cars: 2 },
  { name: 'Public assistance', cars: 1 },
];
/** The category (1 to 5) of a kind of call, by the words in it; anything not recognised is the least detailed, 5. */
export function categoryOf(type: string): 1 | 2 | 3 | 4 | 5 {
  const t = type.toUpperCase();
  if (/\bGUN|KNIFE|SHOOT|STAB|WEAPON|FIREARM/.test(t)) return 1;
  if (/ASSAULT|FIGHT|ROBBERY|MISSING|ABDUCT|KIDNAP|SEXUAL|DOMESTIC|THREAT/.test(t)) return 2;
  if (/BREAK|THEFT (IN PROGRESS|JUST OCCURRED)|PROWLER/.test(t)) return 3;
  if (/COLLISION|IMPAIRED|HAZARD|TRAFFIC|DRIVER|ROAD/.test(t)) return 4;
  return 5;
}

type Measured = Partial<Record<number, number[]>>;
type Seen = Record<string, { t: number; cat: number }>;
/** A number from 0 to 1 that is the same for the same text. */
const unit = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; };

/** The calls that closed since the last look: those gone from the feed while a call older than them is still listed
 *  (the oldest calls leave only because they age out of the window, so their lengths are unknown). */
export function trackCalls(prev: Seen, now: { id: string; t: number; cat: number }[], at: number, prevAt?: number): { seen: Seen; at: number; closed: { cat: number; ms: number }[] } {
  const seen: Seen = Object.fromEntries(now.map((c) => [c.id, { t: c.t, cat: c.cat }])), oldest = Math.min(...now.map((c) => c.t)), closed: { cat: number; ms: number }[] = [];
  // only when the last look was recent: after a gap (a restart) a call that has gone may have closed any time in it
  if (now.length && (prevAt === undefined || at - prevAt <= LOOKED)) for (const [id, c] of Object.entries(prev)) if (!(id in seen) && c.t > oldest) closed.push({ cat: c.cat, ms: at - c.t });
  return { seen, at, closed };
}

/** How long this call lasts: a length drawn from those measured for its category, or, until there are enough, from
 *  about half to nearly twice the category's starting guess. The same call always draws the same length. */
export function durationFor(id: string, cat: number, measured: Measured): number {
  const m = measured[cat], u = unit(id);
  if (m && m.length >= ENOUGH) { const s = [...m].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(u * s.length))]; }
  return Math.round(GUESS[cat - 1] * 60e3 * Math.exp((u - 0.5) * 1.2));
}

/** The cars still at a call this far (ms) into its length: all of them for the first half, then leaving one by one. */
export const carsAt = (cars: number, age: number, length: number) => (age <= length / 2 ? cars : Math.max(1, Math.ceil(cars * ((length - age) / (length / 2)))));

/** Kinds of call named on the map, being neither distressing nor personal; every other kind (and any new one) shows
 *  only its category. Never for the two most serious categories. */
const SHOWN = new Set(['PERSONAL INJURY COLLISION', 'PROPERTY DAMAGE COLLISION', 'FAIL TO REMAIN PROPERTY DAMAGE COLLISION', 'FAIL TO REMAIN PERSONAL INJURY COLLISION', 'HAZARD', 'TRAFFIC OBSTRUCT', 'IMPAIRED DRIVER',
  'THEFT', 'THEFT JUST OCCURRED', 'THEFT IN PROGRESS', 'BREAK & ENTER', 'ATTEMPT BREAK & ENTER', 'BREAK & ENTER IN PROGRESS', 'FRAUD', 'TRESPASS', 'FIRE', 'FIRE ALARM', 'SEE AMBULANCE']);
const sentence = (s: string) => { const l = s.toLowerCase().replace(/\s+/g, ' ').trim(); return l[0].toUpperCase() + l.slice(1); };

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** The middle of the 250 m square a point is in. */
function blur(lat: number, lon: number): [number, number] {
  const dl = CELL / 111_320, dn = CELL / (111_320 * Math.cos((43.7 * Math.PI) / 180)), r = (v: number, d: number) => Math.round(((Math.floor(v / d) + 0.5) * d) * 1e6) / 1e6;
  return [r(lat, dl), r(lon, dn)];
}
const divisionName = (d: string) => (d === 'HP' ? 'Highway Patrol' : /^D\d+$/.test(d) ? `Division ${d.slice(1)}` : d);

export function policeEvents(features: { attributes: Record<string, any> }[], now: number, measured: Measured = {}, streetsNear?: (lat: number, lon: number, r: number, highways?: boolean) => number[][] | undefined, snap?: (names: string[], lat: number, lon: number) => [number, number] | undefined): CityEvent[] {
  const out: CityEvent[] = [];
  for (const { attributes: a } of features) {
    const t = Number(a.OCCURRENCE_TIME), lat = Number(a.LATITUDE), lon = Number(a.LONGITUDE);
    if (!Number.isFinite(t) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const cat = categoryOf(String(a.CALL_TYPE ?? '')), k = CATEGORIES[cat - 1], hide = cat <= 2, division = String(a.DIVISION ?? ''), id = `toronto-police:${t}-${a.OBJECTID}`;
    const length = durationFor(id, cat, measured); if (now - t > length) continue;   // over: the simulated end
    // a call on an expressway is placed at the nearest ordinary corner: put it back on the expressway its cross streets name
    const cross = String(a.CROSS_STREETS ?? '').split(' - ').map((s) => s.trim()).filter(Boolean), onHighway = hide ? undefined : snap?.(cross, lat, lon), [la, lo] = hide ? blur(lat, lon) : onHighway ?? [lat, lon];
    const crossStreets = !hide && cross.length ? cross.map(title).join(' at ') : undefined;
    const type = String(a.CALL_TYPE ?? '').toUpperCase().trim(), summary = cat >= 3 && SHOWN.has(type) ? sentence(type) : undefined;
    out.push({
      id, kind: 'police', source: 'toronto-police', basis: 'observed',
      title: summary ?? k.name, lat: la, lon: lo, place: crossStreets ?? divisionName(division), t, start: t, expires: t + length,
      severity: cat === 1 ? 3 : cat === 2 ? 2 : 1,
      props: { category: cat, categoryName: k.name, summary, cars: carsAt(k.cars, now - t, length), division: divisionName(division), crossStreets, roads: streetsNear?.(la, lo, 120, !!onHighway) },
    });
  }
  return out;
}

export default defineAdapter({
  id: 'toronto-police',
  intervalMs: 2 * 60e3,
  staleAfterMs: 20 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<{ features?: { attributes: Record<string, any> }[] }>(URL_, { timeoutMs: 30e3 }), now = Date.now(), f = d.features ?? [];
    // learn from the calls that closed since the last look, kept between restarts
    const list = f.map(({ attributes: a }) => ({ id: `toronto-police:${a.OCCURRENCE_TIME}-${a.OBJECTID}`, t: Number(a.OCCURRENCE_TIME), cat: categoryOf(String(a.CALL_TYPE ?? '')) })).filter((c) => Number.isFinite(c.t));
    // ('measured:2': the first lengths, before restarts were allowed for, are set aside)
    const last = ctx.cacheGet<{ seen: Seen; at: number }>('looked'), { seen, closed } = trackCalls(last?.seen ?? {}, list, now, last?.at), measured = ctx.cacheGet<Measured>('measured:2') ?? {};
    for (const c of closed) measured[c.cat] = [...(measured[c.cat] ?? []), c.ms].slice(-KEEP);
    ctx.cacheSet('looked', { seen, at: now }, 30 * 86400e3); if (closed.length) { ctx.cacheSet('measured:2', measured, 90 * 86400e3); ctx.log(`closed: ${closed.map((c) => `${c.cat}:${Math.round(c.ms / 60e3)}m`).join(' ')}`); }
    ctx.setEvents(policeEvents(f, now, measured, streetsNear, snapToExpressway));
  },
});
