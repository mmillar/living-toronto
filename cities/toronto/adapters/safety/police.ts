import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';

/**
 * Toronto Police calls for service, from the service's public map of calls (the last few hours), shown only as one of
 * five general categories with a typical number of cars: the kind of call never leaves the server. The two most
 * serious categories are also moved to the middle of a 250 m square, without their cross streets, so a call cannot be
 * tied to a building. A call is shown for an hour from its time, or until it leaves the feed.
 */
const URL_ = 'https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/C4S_Public_NoGO/FeatureServer/0/query?where=1%3D1&outFields=*&returnGeometry=false&f=json';
const SHOW = 3600e3, CELL = 250;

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

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
/** The middle of the 250 m square a point is in. */
function blur(lat: number, lon: number): [number, number] {
  const dl = CELL / 111_320, dn = CELL / (111_320 * Math.cos((43.7 * Math.PI) / 180)), r = (v: number, d: number) => Math.round(((Math.floor(v / d) + 0.5) * d) * 1e6) / 1e6;
  return [r(lat, dl), r(lon, dn)];
}
const divisionName = (d: string) => (d === 'HP' ? 'Highway Patrol' : /^D\d+$/.test(d) ? `Division ${d.slice(1)}` : d);

export function policeEvents(features: { attributes: Record<string, any> }[], now: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const { attributes: a } of features) {
    const t = Number(a.OCCURRENCE_TIME), lat = Number(a.LATITUDE), lon = Number(a.LONGITUDE);
    if (!Number.isFinite(t) || !Number.isFinite(lat) || !Number.isFinite(lon) || now - t > SHOW) continue;
    const cat = categoryOf(String(a.CALL_TYPE ?? '')), k = CATEGORIES[cat - 1], hide = cat <= 2, division = String(a.DIVISION ?? '');
    const cross = String(a.CROSS_STREETS ?? '').split(' - ').map((s) => s.trim()).filter(Boolean), [la, lo] = hide ? blur(lat, lon) : [lat, lon];
    const crossStreets = !hide && cross.length ? cross.map(title).join(' at ') : undefined;
    out.push({
      id: `toronto-police:${t}-${a.OBJECTID}`, kind: 'police', source: 'toronto-police', basis: 'observed',
      title: k.name, lat: la, lon: lo, place: crossStreets ?? divisionName(division), t, start: t, expires: t + SHOW,
      severity: cat === 1 ? 3 : cat === 2 ? 2 : 1,
      props: { category: cat, cars: k.cars, division: divisionName(division), crossStreets },
    });
  }
  return out;
}

export default defineAdapter({
  id: 'toronto-police',
  intervalMs: 2 * 60e3,
  staleAfterMs: 20 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<{ features?: { attributes: Record<string, any> }[] }>(URL_, { timeoutMs: 30e3 });
    ctx.setEvents(policeEvents(d.features ?? [], Date.now()));
  },
});
