/**
 * The rules behind a power outage on the map, kept apart from the drawing so they can be tested: which buildings get a
 * lightning bolt, the cells that shade the area, and the colour for its size.
 */
type Ring = [number, number][];

export const inside = (poly: Ring, x: number, z: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };

/** A random number generator that gives the same numbers for the same seed. */
function seeded(seed: string) {
  let h = 2166136261; for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The buildings (footprint bounds x0, z0, x1, z1) inside an outage's area that get a bolt: as many as the customers
 *  out, no more than are inside or than the cap, chosen at random but the same each time for the same outage. */
export function pickBuildings<B extends number[]>(boxes: B[], ring: Ring, customers: number, seed: string, cap = 1000): B[] {
  const inn = boxes.filter((b) => inside(ring, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)), r = seeded(seed);
  for (let i = inn.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [inn[i], inn[j]] = [inn[j], inn[i]]; }
  return inn.slice(0, Math.max(0, Math.min(customers, cap)));
}

/** The centres of the cells (cell metres square) inside an outage's area, to shade it. */
export function shadeCells(ring: Ring, cell: number): [number, number][] {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), out: [number, number][] = [];
  for (let x = Math.min(...xs) + cell / 2; x < Math.max(...xs); x += cell) for (let z = Math.min(...zs) + cell / 2; z < Math.max(...zs); z += cell) if (inside(ring, x, z)) out.push([x, z]);
  return out;
}

/** Toronto Hydro's colour for an outage of this many customers. */
export const bandColour = (n: number) => (n > 5000 ? '#BE281E' : n > 1000 ? '#007EA8' : n > 500 ? '#A23DD9' : n > 50 ? '#BF8808' : '#01A75A');

/** The map of where the power is out: a w by h grid over the box, 255 where a pixel's centre is inside an outage's
 *  area, 0 elsewhere (row by row from z0). The lights at night read it, so windows and lamps go dark there. */
export function rasterize(rings: Ring[], box: { x0: number; z0: number; x1: number; z1: number }, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h), sx = (box.x1 - box.x0) / w, sz = (box.z1 - box.z0) / h;
  for (const r of rings) {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - box.x0) / sx)), i1 = Math.min(w - 1, Math.floor((Math.max(...xs) - box.x0) / sx));
    const j0 = Math.max(0, Math.floor((Math.min(...zs) - box.z0) / sz)), j1 = Math.min(h - 1, Math.floor((Math.max(...zs) - box.z0) / sz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside(r, box.x0 + (i + 0.5) * sx, box.z0 + (j + 0.5) * sz)) out[j * w + i] = 255;
  }
  return out;
}

/** An outage's icon: a dark orange lightning bolt with a dark outline, the size of a fire's icon. */
export function outageIconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 82" width="67" height="86">`
    + `<path class="bolt" d="M41.9 3.2 15.5 43.1H30.9L22.1 78.8 49.6 34.7H34.2L47.4 3.2z" fill="#d2600f" stroke="#1f1f1f" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M40.5 7.5 22.5 39.5" stroke="#f6a623" stroke-width="2.4" stroke-linecap="round" opacity=".8"/></svg>`;
}

/** The area the power-out map covers: the outages' areas, together, with `pad` metres round them. */
export function powerBox(rings: Ring[], pad: number): { x0: number; z0: number; x1: number; z1: number } {
  const xs = rings.flatMap((r) => r.map((p) => p[0])), zs = rings.flatMap((r) => r.map((p) => p[1]));
  return { x0: Math.min(...xs) - pad, z0: Math.min(...zs) - pad, x1: Math.max(...xs) + pad, z1: Math.max(...zs) + pad };
}
