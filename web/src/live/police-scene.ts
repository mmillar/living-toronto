/**
 * A police call's icon: a badge whose detail tells how serious its category is (1 the most, 5 the least), so the
 * map says how serious without saying what. Category 5 is a plain navy shield; each step up adds a part: a silver rim,
 * a star in the middle, a banner across the top, and for the most serious a crown of points with rivets, in gold.
 */
export function policeBadgeSvg(category: number): string {
  const c = Math.max(1, Math.min(5, Math.round(category))), ink = '#1f1f1f', silver = '#cfd4dc', gold = '#e0b43c', metal = c === 1 ? gold : silver;
  const shield = 'M32 8 52 15C52 41 45 57 32 67 19 57 12 41 12 15Z', parts: string[] = [];
  if (c <= 4) parts.push(`<path class="detail" d="M32 12.5 47.5 18C47.5 39.5 42 53 32 61.5 22 53 16.5 39.5 16.5 18Z" fill="none" stroke="${silver}" stroke-width="2.2"/>`);
  if (c <= 3) { const star = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 4.6 : 11, a = (i * Math.PI) / 5 - Math.PI / 2; return `${(32 + r * Math.cos(a)).toFixed(1)} ${(40 + r * Math.sin(a)).toFixed(1)}`; }).join(' '); parts.push(`<path class="detail" d="M${star}Z" fill="${metal}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`); }
  if (c <= 2) parts.push(`<g class="detail"><path d="M17 21.5h30l-2.5 4.5 2.5 4.5H17l2.5-4.5z" fill="${silver}" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M23 26h18" stroke="#1d2f55" stroke-width="1.6" stroke-linecap="round"/></g>`);
  if (c === 1) parts.push(`<g class="detail" fill="${gold}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"><path d="M22 9.5 24.5 2 27.5 7.5 32 0.5 36.5 7.5 39.5 2 42 9.5 32 6z"/><circle cx="19.5" cy="17" r="1.6"/><circle cx="44.5" cy="17" r="1.6"/><circle cx="32" cy="59" r="1.6"/></g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 -2 56 72" width="${(56 * 0.95).toFixed(0)}" height="${(72 * 0.95).toFixed(0)}"><path class="shield" d="${shield}" fill="#1d2f55" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>${parts.join('')}</svg>`;
}

/** A line moved off sideways by `off` metres (positive to the left of its direction), each corner along the mean of its
 *  two edges' normals, as a lane beside a street's centre line. */
export function laneLine(line: [number, number][], off: number): [number, number][] {
  const n = line.length, nrm = (a: [number, number], b: [number, number]) => { const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1; return [-ez / l, ex / l]; };
  return line.map((p, i) => {
    const a = i > 0 ? nrm(line[i - 1], p) : null, b = i < n - 1 ? nrm(p, line[i + 1]) : null, e = b ?? a!;
    let mx = (a?.[0] ?? 0) + (b?.[0] ?? 0), mz = (a?.[1] ?? 0) + (b?.[1] ?? 0); const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    const k = off / Math.max(0.5, mx * e[0] + mz * e[1]); return [p[0] + mx * k, p[1] + mz * k] as [number, number];
  });
}

/** A number from 0 to 1 that is the same for the same text. */
const unit = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; };
export type CarModel = 'tpsSedan' | 'tpsSuv' | 'tpsTraffic';
/** The cars a call brings: Toronto Police cruisers, about four in ten of them SUVs, or for Highway Patrol (Traffic
 *  Services) its grey scout cars. The same call always brings the same mix. */
export function carModels(n: number, division: string, seed: string): CarModel[] {
  return Array.from({ length: n }, (_, i) => (division === 'Highway Patrol' ? 'tpsTraffic' : unit(seed + ':' + i) < 0.4 ? 'tpsSuv' : 'tpsSedan'));
}

/** The map of where traffic is slowed: a w by h grid over the box (row by row from z0), 255 at the middle of each
 *  circle easing to 0 at its edge, the strongest where circles overlap. */
export function jamMap(circles: { x: number; z: number; r: number }[], box: { x0: number; z0: number; x1: number; z1: number }, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h), sx = (box.x1 - box.x0) / w, sz = (box.z1 - box.z0) / h;
  for (const c of circles) {
    const i0 = Math.max(0, Math.floor((c.x - c.r - box.x0) / sx)), i1 = Math.min(w - 1, Math.floor((c.x + c.r - box.x0) / sx)), j0 = Math.max(0, Math.floor((c.z - c.r - box.z0) / sz)), j1 = Math.min(h - 1, Math.floor((c.z + c.r - box.z0) / sz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(box.x0 + (i + 0.5) * sx - c.x, box.z0 + (j + 0.5) * sz - c.z) / c.r; if (d >= 1) continue;
      const t = 1 - d, v = Math.round(255 * t * t * (3 - 2 * t)); if (v > out[j * w + i]) out[j * w + i] = v;
    }
  }
  return out;
}
