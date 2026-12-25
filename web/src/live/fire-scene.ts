/**
 * The rules behind a fire on the map, kept apart from the drawing so they can be tested: which icon a fire wears,
 * which truck each unit sent is drawn as, where the trucks park, and which fires are new enough to ring the bell for.
 */

/** The icon for an alarm level: a plain flame below the first alarm, then the level, up to five. */
export const alarmIcon = (alarm: number) => (alarm >= 1 ? `fire${Math.min(5, Math.floor(alarm))}` : 'fire');

/** Whether a fire of this kind is in a building (and its icon goes on the roof), not outdoors or in a vehicle. */
export const inBuilding = (title: string) => !/grass|rubbish|brush|vehicle|car|outdoor|dumpster|tree|hydro pole|transformer/i.test(title);

/** The fire's icon: an orange flame with a dark outline and a lighter heart, and in front of it one yellow alarm bell
 *  for each alarm the fire has reached (up to five; none below the first alarm). */
export function fireIconSvg(alarm: number): string {
  const n = Math.max(0, Math.min(5, Math.floor(alarm))), ink = '#1f1f1f', R = 15, gap = n > 3 ? 21 : 30;
  const half = n ? ((n - 1) / 2) * gap + R + 2 : 0, x0 = Math.min(-2, 32 - half), x1 = Math.max(66, 32 + half), W = x1 - x0, H = 82, PX = 1.05;
  const bells = Array.from({ length: n }, (_, i) => {
    const x = 32 + (i - (n - 1) / 2) * gap, line = `stroke="${ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"`;
    // a yellow bell with its clapper below and its hanger above; ringing lines at the two ends of the row
    return `<g class="bell" transform="translate(${x.toFixed(1)} 63) scale(1.3)">`
      + `<path d="M-2.4 7.2a2.4 2.4 0 0 0 4.8 0z" fill="#ff9800" ${line}/>`
      + `<path d="M0-8.2v-2.6" fill="none" ${line}/>`
      + `<path d="M-7.6 7.2c-.9 0-1.2-1-.6-1.6C-6.3 4-5.2 2-5.2-1.4-5.2-5.6-2.8-8.2 0-8.2S5.2-5.6 5.2-1.4C5.2 2 6.3 4 8.2 5.6c.6.6.3 1.6-.6 1.6z" fill="#ffc107" ${line}/>`
      + (i === 0 ? `<path d="M-8.6-8.4a10.5 10.5 0 0 0-2.6 6.6" fill="none" ${line}/>` : '') + (i === n - 1 ? `<path d="M8.6-8.4a10.5 10.5 0 0 1 2.6 6.6" fill="none" ${line}/>` : '')
      + `</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${W} ${H}" width="${(W * PX).toFixed(0)}" height="${(H * PX).toFixed(0)}">`
    + `<g class="flame"><path d="M32 3C27 13 20 18 18.5 30 15.5 26.5 13.5 22 13.5 17.5 7 25.5 4 34 4 44.5 4 59.5 16.5 70 32 70S60 59.5 60 44.5C60 34 56 25.5 50.5 19.5 49.5 24.5 47.5 28 44.5 30.5 44.5 20 39.5 10 32 3z" fill="#f6a623" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="M32 31C28 39 21.5 43.5 21.5 53 21.5 60.5 26.5 65 32 65S42.5 60.5 42.5 53C42.5 44 36 39 32 31z" fill="#ffd45c"/></g>`
    + bells + `</svg>`;
}

/** How to find the building a fire is in, from its title: the nearest within 45 m (the tallest, for a highrise fire),
 *  or null for a fire outdoors or in a vehicle. The icon and the trucks both use it, so they agree. */
export const buildingSearch = (title: string): { r: number; tall: boolean } | null => (inBuilding(title) ? { r: 45, tall: /highrise/i.test(title) } : null);

export type Truck = 'pumper' | 'aerial' | 'rescue' | 'command';
/** A unit's call sign → the truck drawn for it (Toronto Fire's letters: P pumper, A/LA/T aerial or tower, R rescue, S squad,
 *  HZ hazmat, HR highrise, C/CMD/D command). Fireboats are left out: they are on the water, not at the curb. */
export function truckKind(unit: string): Truck | null {
  const p = /^[A-Z]+/.exec(unit.toUpperCase())?.[0] ?? '';
  if (p === 'FB') return null;
  if (p === 'A' || p === 'LA' || p === 'T' || p === 'AT') return 'aerial';
  if (p === 'R' || p === 'S' || p === 'HZ' || p === 'HR' || p === 'HM') return 'rescue';
  if (p === 'C' || p === 'CMD' || p === 'D' || p === 'DC' || p === 'PL') return 'command';
  return 'pumper';
}

/** Where trucks of these lengths park around a fire, in metres east (x) and south (z) of it: in pairs either side of the
 *  street's centre line, each pair as long as its longer truck with 1.5 m between pairs, the whole line centred on the
 *  fire, all facing the way the street runs (degrees clockwise from north). */
export function parkTrucks(lengths: number[], heading: number): { x: number; z: number; heading: number }[] {
  const h = (heading * Math.PI) / 180, f = [Math.sin(h), -Math.cos(h)], r = [Math.cos(h), Math.sin(h)], GAP = 1.5;
  const rows: number[] = []; for (let i = 0; i < lengths.length; i += 2) rows.push(Math.max(lengths[i], lengths[i + 1] ?? 0));
  const total = rows.reduce((s, l) => s + l, 0) + GAP * Math.max(0, rows.length - 1), mid: number[] = [];
  let at = -total / 2; for (const l of rows) { mid.push(at + l / 2); at += l + GAP; }
  return lengths.map((_, i) => {
    const a = mid[Math.floor(i / 2)], b = i % 2 ? 3.2 : -3.2;
    return { x: a * f[0] + b * r[0], z: a * f[1] + b * r[1], heading };
  });
}

type Box = [number, number, number, number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Where trucks of these lengths park around a burning building (its footprint's bounds x0, z0, x1, z1; z grows
 *  southward): in a ring 6.5 m out from its walls, each parallel to its wall, the first on the side nearest the street
 *  (where the fire service placed the call) and the rest either side of it in turn, wrapping round the building. A spot
 *  inside another building is passed over; when a ring is full the next forms 7 m further out. */
export function aroundBuilding(box: Box, lengths: number[], street: { x: number; z: number }, blocked: (x: number, z: number) => boolean): { x: number; z: number; heading: number }[] {
  const out: { x: number; z: number; heading: number }[] = [], GAP = 1.5; let i = 0;
  for (let ring = 0; ring < 4 && i < lengths.length; ring++) {
    const d = 6.5 + ring * 7, X0 = box[0] - d, Z0 = box[1] - d, X1 = box[2] + d, Z1 = box[3] + d, W = X1 - X0, H = Z1 - Z0, P = 2 * (W + H);
    // round the ring clockwise from its north-west corner: east along the north side, south, west, then north
    const at = (s: number) => { s = ((s % P) + P) % P; if (s < W) return { x: X0 + s, z: Z0, heading: 90 }; s -= W; if (s < H) return { x: X1, z: Z0 + s, heading: 180 }; s -= H; if (s < W) return { x: X1 - s, z: Z1, heading: 270 }; s -= W; return { x: X0, z: Z1 - s, heading: 0 }; };
    const cx = clamp(street.x, X0, X1), cz = clamp(street.z, Z0, Z1);
    const sides: [number, number][] = [[Math.hypot(street.x - cx, street.z - Z0), cx - X0], [Math.hypot(street.x - X1, street.z - cz), W + cz - Z0], [Math.hypot(street.x - cx, street.z - Z1), W + H + X1 - cx], [Math.hypot(street.x - X0, street.z - cz), 2 * W + H + Z1 - cz]];
    let s0 = sides.reduce((a, b) => (b[0] < a[0] ? b : a))[1], lo = 0, hi = 0, first = true, right = true;
    while (i < lengths.length) {
      const L = lengths[i], room = first ? L <= P - GAP : hi - lo + GAP + L <= P - GAP; if (!room) break;
      const s = first ? s0 : right ? hi + GAP + L / 2 : lo - GAP - L / 2, p = at(s);
      if (blocked(p.x, p.z)) { if (first) { s0 += 3; if (s0 > 2 * P) break; } else if (right) hi += 3; else lo -= 3; continue; }
      out.push(p); i++;
      if (first) { lo = s - L / 2; hi = s + L / 2; first = false; } else if (right) hi = s + L / 2; else lo = s - L / 2;
      right = !right;
    }
  }
  return out;
}

/** The block of streets round a building: from its centre, a line every 5° out to the nearest street it meets (within
 *  maxR); where one meets none, that point is `open` (no street on that side, e.g. a park). The points, in turn, make a
 *  polygon whose edges run along the surrounding streets. Streets are lines of [x, z] points. */
export function blockAround(c: { x: number; z: number }, roads: [number, number][][], maxR = 220, rays = 72): { c: { x: number; z: number }; pts: [number, number][]; open: boolean[] } {
  const pts: [number, number][] = [], open: boolean[] = [];
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * Math.PI * 2, dx = Math.sin(a), dz = -Math.cos(a); let best = maxR, hit = false;
    for (const road of roads) for (let i = 0; i + 1 < road.length; i++) {
      const [x1, z1] = road[i], [x2, z2] = road[i + 1], ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const qx = x1 - c.x, qz = z1 - c.z, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den;
      if (t > 1 && t < best && u >= 0 && u <= 1) { best = t; hit = true; }
    }
    pts.push([c.x + dx * best, c.z + dz * best]); open.push(!hit);
  }
  return { c, pts, open };
}

/** A place a truck could stand: its centre, the way it would face (degrees clockwise from north), and a cost added to
 *  its distance from the building when spots are compared (the far lane of a street costs a little more). */
export type Spot = { x: number; z: number; heading: number; extra?: number };
const MAXLEN = 11.5, headingOf = (dx: number, dz: number) => Math.round((((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) * 100) / 100;

/** Spots on the streets round a building (blockAround), every 2 m: the lane on the building's side of each street, 3.2 m
 *  in from its centre line, and the far lane, 3.2 m out. None on an open side, within a truck's length of one, or in a
 *  building. */
export function laneSpots(b: ReturnType<typeof blockAround>, blocked: (x: number, z: number) => boolean): Spot[] {
  const out: Spot[] = [], n = b.pts.length;
  for (const off of [-3.2, 3.2]) {
    // the lane: each point moved off the centre line along the mean of its two edges' normals (inward is negative)
    const nrm = (a: [number, number], q: [number, number]) => { const ex = q[0] - a[0], ez = q[1] - a[1], l = Math.hypot(ex, ez) || 1; let nx = -ez / l, nz = ex / l; const mx = (a[0] + q[0]) / 2 - b.c.x, mz = (a[1] + q[1]) / 2 - b.c.z; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };
    const lane = b.pts.map((p, k) => { const [ax, az] = nrm(b.pts[(k - 1 + n) % n], p), [bx, bz] = nrm(p, b.pts[(k + 1) % n]); let mx = ax + bx, mz = az + bz; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l; const k2 = off / Math.max(0.5, mx * bx + mz * bz); return [p[0] + mx * k2, p[1] + mz * k2] as [number, number]; });
    const len = lane.map((p, k) => Math.hypot(lane[(k + 1) % n][0] - p[0], lane[(k + 1) % n][1] - p[1])), P = len.reduce((a, v) => a + v, 0);
    const at = (s: number) => { s = ((s % P) + P) % P; let k = 0; while (k < n - 1 && s > len[k]) { s -= len[k]; k++; } const a = lane[k], q = lane[(k + 1) % n], u = len[k] ? s / len[k] : 0;
      return { x: a[0] + (q[0] - a[0]) * u, z: a[1] + (q[1] - a[1]) * u, heading: headingOf(q[0] - a[0], q[1] - a[1]), open: b.open[k] || b.open[(k + 1) % n] }; };
    for (let s = 0; s < P; s += 2) {
      const p = at(s); if (p.open || at(s - MAXLEN / 2).open || at(s + MAXLEN / 2).open || blocked(p.x, p.z)) continue;
      out.push({ x: p.x, z: p.z, heading: p.heading, extra: off > 0 ? 4 : 0 });
    }
  }
  return out;
}

/** Spots along an alley, driveway or service road, every 2 m, leaving half a truck's length at each end. */
export function lineSpots(line: [number, number][], blocked: (x: number, z: number) => boolean): Spot[] {
  const out: Spot[] = []; let total = 0; const seg = line.slice(1).map((q, i) => { const l = Math.hypot(q[0] - line[i][0], q[1] - line[i][1]); total += l; return l; });
  for (let s = MAXLEN / 2; s <= total - MAXLEN / 2 + 1e-9; s += 2) {
    let k = 0, r = s; while (k < seg.length - 1 && r > seg[k]) { r -= seg[k]; k++; }
    const a = line[k], q = line[k + 1], u = seg[k] ? r / seg[k] : 0, x = a[0] + (q[0] - a[0]) * u, z = a[1] + (q[1] - a[1]) * u;
    if (!blocked(x, z)) out.push({ x, z, heading: headingOf(q[0] - a[0], q[1] - a[1]) });
  }
  return out;
}

const inside = (poly: [number, number][], x: number, z: number) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
/** Spots in a parking lot: a 3 m grid lined up with the lot's longest side, each with room for the longest truck
 *  (and a little either side) inside the lot. */
export function lotSpots(poly: [number, number][], blocked: (x: number, z: number) => boolean): Spot[] {
  let best = 0, fx = 1, fz = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l > best) { best = l; fx = (q[0] - a[0]) / l; fz = (q[1] - a[1]) / l; } }
  const rx = -fz, rz = fx, along = poly.map(([x, z]) => x * fx + z * fz), across = poly.map(([x, z]) => x * rx + z * rz), out: Spot[] = [], heading = headingOf(fx, fz);
  for (let u = Math.min(...along); u <= Math.max(...along); u += 3) for (let v = Math.min(...across); v <= Math.max(...across); v += 3) {
    const x = u * fx + v * rx, z = u * fz + v * rz, h = MAXLEN / 2, w = 1.6;
    if (![[0, 0], [h, w], [h, -w], [-h, w], [-h, -w]].every(([a, c]) => inside(poly, x + fx * a + rx * c, z + fz * a + rz * c)) || blocked(x, z)) continue;
    out.push({ x, z, heading });
  }
  return out;
}

/** Whether two trucks overlap, each a rectangle its length by 2.5 m wide, with a little room round it. */
function overlap(a: Spot & { len: number }, b: Spot & { len: number }) {
  const ax = (h: number) => { const r = (h * Math.PI) / 180; return [[Math.sin(r), -Math.cos(r)], [Math.cos(r), Math.sin(r)]]; }, A = ax(a.heading), B = ax(b.heading), dx = b.x - a.x, dz = b.z - a.z;
  const ext = (t: Spot & { len: number }, F: number[][], n: number[]) => (t.len / 2 + 0.75) * Math.abs(F[0][0] * n[0] + F[0][1] * n[1]) + 1.85 * Math.abs(F[1][0] * n[0] + F[1][1] * n[1]);
  return [...A, ...B].every((n) => Math.abs(dx * n[0] + dz * n[1]) <= ext(a, A, n) + ext(b, B, n));
}

/** Each truck to the free spot nearest the building (bounds x0, z0, x1, z1), the trucks marked `first` (those that
 *  pour water) choosing before the rest; no two overlap. Given in the trucks' order; null for one with no room. */
export function placeTrucks(trucks: { len: number; first?: boolean }[], spots: Spot[], box: Box): (Spot | null)[] {
  const cost = (p: Spot) => Math.hypot(Math.max(box[0] - p.x, 0, p.x - box[2]), Math.max(box[1] - p.z, 0, p.z - box[3])) + (p.extra ?? 0);
  const order = spots.map((p) => ({ p, c: cost(p) })).sort((a, b) => a.c - b.c).map((o) => o.p), taken: (Spot & { len: number })[] = [], out: (Spot | null)[] = trucks.map(() => null);
  const turn = trucks.map((t, i) => i).sort((a, b) => Number(!!trucks[b].first) - Number(!!trucks[a].first) || a - b);
  for (const i of turn) { const len = trucks[i].len, p = order.find((q) => !taken.some((t) => overlap(t, { ...q, len }))); if (p) { taken.push({ ...p, len }); out[i] = { x: p.x, z: p.z, heading: p.heading }; } }
  return out;
}

/** The trucks that pour water on the fire: the engines with pumps and the aerial ladders. */
export const sprays = (k: Truck) => k === 'pumper' || k === 'aerial';

type P3 = { x: number; y: number; z: number };
/** A stream of water from a truck at `at` to the building: a pumper's from its roof at the nearest wall, low (up to 8 m
 *  up); an aerial's from its ladder onto the roof, as high as a ladder reaches (35 m). `via` is the arc's control
 *  point, above both ends. */
export function streamOf(kind: Truck, at: P3, box: Box, base: number, top: number): { from: P3; via: P3; to: P3 } {
  const wx = clamp(at.x, box[0], box[2]), wz = clamp(at.z, box[1], box[3]), from = { x: at.x, y: at.y + (kind === 'aerial' ? 4.2 : 3.3), z: at.z };
  let to: P3;
  if (kind === 'aerial') { const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, k = Math.min(1, 3 / (Math.hypot(cx - wx, cz - wz) || 1)); to = { x: wx + (cx - wx) * k, y: Math.min(top, base + 35), z: wz + (cz - wz) * k }; }
  else { const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2; to = { x: wx + (cx - wx) * 0.15, y: Math.min(top, base + 8), z: wz + (cz - wz) * 0.15 }; }   // a little in from the bounds: a building rarely fills its box's corners
  const run = Math.hypot(to.x - from.x, to.z - from.z);
  return { from, to, via: { x: (from.x + to.x) / 2, y: Math.max(from.y, to.y) + 2 + run * 0.35, z: (from.z + to.z) / 2 } };
}

/** Which way to line the trucks up: the street's direction (`prefer`) when they all fit there; otherwise the direction, in
 *  15° steps, that puts the fewest of them inside a building (a curved street's two corners can point across it), the
 *  smaller turn winning a tie. Nowhere better: the street's direction stands. */
export function parkHeading(lengths: number[], prefer: number, blocked: (x: number, z: number) => boolean): number {
  const count = (h: number) => parkTrucks(lengths, h).filter((p) => blocked(p.x, p.z)).length;
  let best = prefer, bn = count(prefer);
  for (let turn = 15; turn <= 90 && bn > 0; turn += 15) for (const h of [prefer + turn, prefer - turn]) { const n = count(h); if (n < bn) { bn = n; best = (h + 360) % 360; } }
  return best;
}

/** The bell for an alarm level: one ring for each alarm, up to five, with a pause between them, and one short ring for a
 *  fire below the first alarm. Each ring: when it starts and how long it lasts, in seconds. */
export function bellPattern(alarm: number): { at: number; seconds: number }[] {
  if (alarm < 1) return [{ at: 0, seconds: 0.3 }];
  return Array.from({ length: Math.min(5, Math.floor(alarm)) }, (_, i) => ({ at: i * 0.8, seconds: 0.55 }));
}

/** The alarm level to ring when something is selected: a fire's own, unless that fire was already the one selected;
 *  null for anything else. */
export function ringOnSelect(prev: string | null, ev: { id: string; kind: string; props: Record<string, unknown> } | undefined): number | null {
  return ev?.kind === 'fire' && ev.id !== prev ? Number(ev.props.alarm) || 0 : null;
}

/** Which fires to ring for: none on the first look (those were burning before the page opened), then any never seen
 *  before, and any that has gone up to an alarm level higher than it has rung for. */
export class FireWatch {
  private rung = new Map<string, number>(); private first = true;
  update(fires: Iterable<{ id: string; alarm: number }>): { id: string; alarm: number }[] {
    const ring: { id: string; alarm: number }[] = [];
    for (const { id, alarm } of fires) { const was = this.rung.get(id); if (was === undefined || alarm > was) { this.rung.set(id, alarm); if (!this.first) ring.push({ id, alarm }); } }
    this.first = false; return ring;
  }
}
