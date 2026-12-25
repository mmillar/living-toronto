import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/**
 * Where fire trucks can stand off the street, from OpenStreetMap (cities/toronto/bake/lots.py writes lots.json.gz):
 * parking lots, as outlines, and service roads (alleys, driveways, emergency access), as lines, each [lat, lon, ...].
 */
const CELL = 0.004;
type Data = { lots: number[][]; lanes: number[][] };
const metres = (a: number, b: number, c: number, d: number) => Math.hypot((c - a) * 111_320, (d - b) * 111_320 * Math.cos((a * Math.PI) / 180));

export class OffStreet {
  private grid = new Map<string, { lots: number[][]; lanes: number[][] }>();
  static from(d: Data): OffStreet {
    const o = new OffStreet();
    for (const k of ['lots', 'lanes'] as const) for (const l of d[k]) {
      const cells = new Set<string>(); for (let i = 0; i + 1 < l.length; i += 2) cells.add(`${Math.floor(l[i] / CELL)},${Math.floor(l[i + 1] / CELL)}`);
      for (const c of cells) { let g = o.grid.get(c); if (!g) o.grid.set(c, (g = { lots: [], lanes: [] })); g[k].push(l); }
    }
    return o;
  }
  static load(): OffStreet { return OffStreet.from(JSON.parse(gunzipSync(readFileSync(new URL('./lots.json.gz', import.meta.url))).toString('utf8'))); }
  /** The lots and lanes with a point within r metres. */
  near(lat: number, lon: number, r: number): Data {
    const out = { lots: new Set<number[]>(), lanes: new Set<number[]>() }, dl = r / 111_320, dn = r / (111_320 * Math.cos((lat * Math.PI) / 180));
    for (let a = Math.floor((lat - dl) / CELL); a <= Math.floor((lat + dl) / CELL); a++) for (let b = Math.floor((lon - dn) / CELL); b <= Math.floor((lon + dn) / CELL); b++) {
      const g = this.grid.get(`${a},${b}`); if (!g) continue;
      for (const k of ['lots', 'lanes'] as const) for (const l of g[k]) if (!out[k].has(l)) for (let i = 0; i + 1 < l.length; i += 2) if (metres(lat, lon, l[i], l[i + 1]) <= r) { out[k].add(l); break; }
    }
    return { lots: [...out.lots], lanes: [...out.lanes] };
  }
}
