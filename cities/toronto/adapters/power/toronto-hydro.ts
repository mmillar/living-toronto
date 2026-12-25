import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import type { CityEvent } from '../../../../shared/model.ts';
import { CITY } from '../../../../shared/city.ts';

/**
 * Toronto Hydro's power outages, from the map on its site (a KUBRA Storm Center map, outagemap.torontohydro.com). The
 * map's public files: a state file naming the current data, a summary with the number of outages, and map tiles (by
 * quadkey) of outages, each with its point, the outline of the area out, the customers affected, the cause, the
 * estimated restoration and the crew's status. Far out, nearby outages are merged into clusters; those tiles are read
 * again a zoom closer until no clusters are left. With no outages (most of the time) only the summary is read.
 */
const BASE = 'https://kubra.io', INSTANCE = 'c3ecf8d4-47fb-4846-9070-70cb83d5368d', VIEW = 'b7626c3d-feea-40d6-ae65-944aa67ffeea';
const LAYER = 'cluster-1';   // the map's outage layer, from its configuration
const AREA = { west: -79.64, south: 43.58, east: -79.11, north: 43.86 }, FROM_ZOOM = 10, TO_ZOOM = 15, MAX_TILES = 200;

/** Google's encoded polyline → [lat, lon] points (5 decimal places). */
export function decodePolyline(s: string): [number, number][] {
  const out: [number, number][] = []; let i = 0, lat = 0, lon = 0;
  while (i < s.length) {
    for (const k of [0, 1]) {
      let shift = 0, v = 0, b: number;
      do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << shift; shift += 5; } while (b >= 32);
      const d = v & 1 ? ~(v >> 1) : v >> 1; if (k === 0) lat += d; else lon += d;
    }
    out.push([lat / 1e5, lon / 1e5]);
  }
  return out;
}

/** A web-map tile's quadkey. */
export function quadkey(x: number, y: number, z: number): string {
  let q = ''; for (let i = z; i > 0; i--) { const m = 1 << (i - 1); q += String((x & m ? 1 : 0) + (y & m ? 2 : 0)); } return q;
}
/** The quadkeys of the tiles at zoom z covering an area. */
export function tilesFor(a: { west: number; south: number; east: number; north: number }, z: number): string[] {
  const n = 2 ** z, tx = (lon: number) => Math.floor(((lon + 180) / 360) * n), ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
  const out: string[] = []; for (let x = tx(a.west); x <= tx(a.east); x++) for (let y = ty(a.north); y <= ty(a.south); y++) out.push(quadkey(x, y, z)); return out;
}

type Tile = { file_data?: { id: string; desc: Record<string, any>; geom: { p?: string[]; a?: string[] } }[] };
const text = (v: unknown) => (v == null ? undefined : typeof v === 'object' ? String((v as Record<string, unknown>)['EN-US'] ?? Object.values(v as object)[0] ?? '') || undefined : String(v) || undefined);
const time = (v: unknown) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : undefined; };
const clock = new Intl.DateTimeFormat('en-CA', { timeZone: CITY.tz, hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' });

/** The outages in the tiles read (clusters aside: they stand for outages read a zoom closer), as events. */
export function outageEvents(tiles: Tile[]): CityEvent[] {
  const seen = new Map<string, CityEvent>();
  for (const t of tiles) for (const o of t.file_data ?? []) {
    if (o.desc?.cluster || seen.has(o.id)) continue;
    const p = o.geom?.p?.[0] ? decodePolyline(o.geom.p[0])[0] : undefined; if (!p) continue;
    const ring = o.geom.a?.[0] ? decodePolyline(o.geom.a[0]) : undefined, customers = Number(o.desc.cust_a?.val) || 0, restore = time(o.desc.etr), start = time(o.desc.start_time);
    seen.set(o.id, {
      id: 'toronto-hydro:' + o.id, kind: 'power-outage', source: 'toronto-hydro', basis: 'observed',
      title: `Power outage, ${customers.toLocaleString('en-CA')} customer${customers === 1 ? '' : 's'}`, lat: p[0], lon: p[1], t: start ?? Date.now(), start,
      severity: customers > 5000 ? 3 : customers > 500 ? 2 : 1,
      props: { customers, cause: text(o.desc.cause), crew: text(o.desc.crew_status), restore, estimatedRestoration: restore ? clock.format(restore) : undefined, comments: text(o.desc.comments), polygon: ring },
    });
  }
  return [...seen.values()];
}

export default defineAdapter({
  id: 'toronto-hydro',
  // not open data: off unless this is set (in .env), until Toronto Hydro says the map's data may be shown
  requires: ['TORONTO_HYDRO_OK'],
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const state = await ctx.json<any>(`${BASE}/stormcenter/api/v1/stormcenters/${INSTANCE}/views/${VIEW}/currentState?preview=false`);
    const summary = await ctx.json<any>(`${BASE}/${state.data.interval_generation_data}/public/summary-1/data.json`);
    if (!(summary.summaryFileData?.totals?.[0]?.total_outages > 0)) { ctx.setEvents([]); return; }
    const path = String(state.data.cluster_interval_generation_data), tiles: Tile[] = [], queue = tilesFor(AREA, FROM_ZOOM); let n = 0;
    while (queue.length && n < MAX_TILES) {
      const q = queue.shift()!; n++;
      let t: Tile; try { t = await ctx.json<Tile>(`${BASE}/${path.replace('{qkh}', q.slice(-3).split('').reverse().join(''))}/public/${LAYER}/${q}.json`); } catch { continue; }   // no file: no outages there
      if ((t.file_data ?? []).some((o) => o.desc?.cluster) && q.length < TO_ZOOM) queue.push(...[0, 1, 2, 3].map((i) => q + i)); else tiles.push(t);
    }
    ctx.setEvents(outageEvents(tiles));
  },
});
