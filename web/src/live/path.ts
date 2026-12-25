/** A polyline of x, z, y, u (u = 1 underground) with arc length, for things that run along a line. y = -1 means at ground level. */
export class Path {
  s: Float32Array; len: number; n: number;
  constructor(public p: Float32Array, public dir = -1, public closed = false) { this.n = p.length / 4; this.s = new Float32Array(this.n); for (let i = 1; i < this.n; i++) this.s[i] = this.s[i - 1] + Math.hypot(p[i * 4] - p[i * 4 - 4], p[i * 4 + 1] - p[i * 4 - 3]); this.len = this.s[this.n - 1]; }
  at(s: number, o: { x: number; y: number; z: number; tx: number; tz: number; u: number }) {
    s = Math.min(this.len, Math.max(0, s)); let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.s[m] <= s) a = m; else b = m; }
    const L = this.s[b] - this.s[a] || 1, t = (s - this.s[a]) / L, p = this.p, i = a * 4, j = b * 4; o.x = p[i] + (p[j] - p[i]) * t; o.z = p[i + 1] + (p[j + 1] - p[i + 1]) * t; o.y = p[i + 2] < 0 && p[i + 2] === -1 ? -1 : p[j + 2] === -1 ? -1 : p[i + 2] + (p[j + 2] - p[i + 2]) * t; o.tx = (p[j] - p[i]) / L; o.tz = (p[j + 1] - p[i + 1]) / L; o.u = t < 0.5 ? p[i + 3] : p[j + 3]; return o;
  }
  project(x: number, z: number, hint = -1): [number, number] { let bd = Infinity, bs = 0; const p = this.p; for (let i = 0; i < this.n - 1; i++) { const ax = p[i * 4], az = p[i * 4 + 1], dx = p[i * 4 + 4] - ax, dz = p[i * 4 + 5] - az, l2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), ex = ax + dx * t - x, ez = az + dz * t - z, s = this.s[i] + Math.sqrt(l2) * t; let d = ex * ex + ez * ez; if (hint >= 0) d += Math.min(400, Math.abs(s - hint)) * 4; if (d < bd) { bd = d; bs = s; } } return [bs, Math.sqrt(bd)]; }
}

/** How far to move something sideways off a line, to the right of its way of travel: (tx, tz) the line's unit direction
 *  (x east, z south), sgn +1 travelling along it and -1 against it, `side` metres. Trains in each direction on a line drawn
 *  once (the subway's centreline) then keep to their own track and pass each other. */
export const sideOffset = (tx: number, tz: number, sgn: number, side: number): [number, number] => [-tz * sgn * side, tx * sgn * side];

/** Points along a train drawn on a path, from its front (at s) back along its length, at most `step` metres apart: where a
 *  click on any part of it should land. */
export function trainPoints(p: Path, s: number, sgn: number, len: number, step: number): [number, number][] {
  const n = Math.max(1, Math.ceil(len / step)), o = { x: 0, y: 0, z: 0, tx: 0, tz: 0, u: 0 }, out: [number, number][] = [];
  for (let k = 0; k <= n; k++) { p.at(s - sgn * (len * k) / n, o); out.push([o.x, o.z]); }
  return out;
}
