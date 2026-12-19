/**
 * An aircraft drawn from a short queue of its reports instead of chasing the newest one. It is shown FLIGHT_DELAY_MS
 * behind the present, so there is nearly always a report on each side of the moment drawn (reports come about every
 * 5 s), and it moves between the two on a curve that leaves each report on its own heading and speed: the nose turns
 * from one heading to the next instead of snapping. Past the last report (the feed is late or down) it carries on along
 * its course, its turn easing out, for up to COAST_MS, when the report expires and the aircraft is taken away.
 */
export const FLIGHT_DELAY_MS = 10_000;
export const COAST_MS = 60_000;
/** how many reports are kept */
const KEEP = 8;
/** faster than any aircraft (m/s): a jump like this is a different aircraft or a bad report, so the queue starts over */
const JUMP = 450;
/** a turn in progress when reports stop eases out over this many seconds, at most at a standard rate turn (3°/s) */
const TURN_EASE = 20, TURN_MAX = 3;

/** One report, in scene metres: heading in degrees (0 north, 90 east), speed and climb in m/s; y is the altitude in
 *  metres, or -2 on the ground. */
export interface FlightFix { t: number; x: number; z: number; y: number; hd?: number | null; v?: number | null; vr?: number | null }
/** Where the aircraft is drawn: heading and climb as it moves there, and how long past its last report it has coasted. */
export interface FlightAt { x: number; z: number; y: number; hd: number; vy: number; coast: number }

const R = Math.PI / 180;
const wrap = (d: number) => ((((d % 360) + 540) % 360) - 180);
const vel = (f: FlightFix): [number, number] | null => (f.hd == null || f.v == null ? null : [Math.sin(f.hd * R) * f.v, -Math.cos(f.hd * R) * f.v]);

export class Flight {
  fixes: FlightFix[] = [];

  push(f: FlightFix) {
    const F = this.fixes;
    if (F.some((g) => g.t === f.t)) return;
    const l = F.at(-1);
    if (l && f.t > l.t && Math.hypot(f.x - l.x, f.z - l.z) / Math.max(1, (f.t - l.t) / 1000) > JUMP) F.length = 0;
    let i = F.length; while (i > 0 && F[i - 1].t > f.t) i--;
    F.splice(i, 0, f);
    if (F.length > KEEP) F.splice(0, F.length - KEEP);
  }

  /** Where it is at time t (ms, the feed's clock), or null with no reports. */
  at(t: number): FlightAt | null {
    const F = this.fixes; if (!F.length) return null;
    const A = F[0], L = F[F.length - 1];
    if (t <= A.t) {   // before the first report: back along its course, so a new aircraft is already flying
      const s = Math.max(-30, (t - A.t) / 1000), v = vel(A) ?? [0, 0];
      return { x: A.x + v[0] * s, z: A.z + v[1] * s, y: A.y, hd: A.hd ?? 0, vy: 0, coast: 0 };
    }
    if (t >= L.t) return this.coast(t);
    let i = F.length - 2; while (i > 0 && F[i].t > t) i--;
    return between(F[i], F[i + 1], t);
  }

  /** Past the last report: on along its course, at its speed and climb, its turn (from the last two reports) easing out. */
  private coast(t: number): FlightAt {
    const F = this.fixes, L = F[F.length - 1], P = F.length > 1 ? F[F.length - 2] : null, ms = Math.min(t - L.t, COAST_MS), s = ms / 1000;
    const h0 = L.hd ?? (P ? Math.atan2(L.x - P.x, -(L.z - P.z)) / R : 0), v = L.v ?? 0;
    const w = P && P.hd != null && L.hd != null ? Math.max(-TURN_MAX, Math.min(TURN_MAX, wrap(L.hd - P.hd) / Math.max(1, (L.t - P.t) / 1000))) : 0;
    const head = (q: number) => h0 + w * TURN_EASE * (1 - Math.exp(-q / TURN_EASE));
    let x = L.x, z = L.z;
    if (!w) { x += Math.sin(h0 * R) * v * s; z -= Math.cos(h0 * R) * v * s; }
    else for (let q = 0; q < s; q += 1) { const d = Math.min(1, s - q), h = head(q + d / 2) * R; x += Math.sin(h) * v * d; z -= Math.cos(h) * v * d; }
    const vr = L.y === -2 ? 0 : L.vr ?? 0;
    return { x, z, y: L.y === -2 ? -2 : Math.max(0, L.y + vr * s), hd: ((head(s) % 360) + 360) % 360, vy: vr, coast: ms };
  }
}

/** Between two reports: a cubic curve through both, leaving each on its own velocity (Hermite). A velocity that points
 *  away from where the aircraft actually went, or is missing, gives way to the straight line between them. */
function between(A: FlightFix, B: FlightFix, t: number): FlightAt {
  const T = (B.t - A.t) / 1000, u = (t - A.t) / (B.t - A.t), cx = B.x - A.x, cz = B.z - A.z, len = Math.hypot(cx, cz);
  const tangent = (f: FlightFix): [number, number] => {
    const v = vel(f); if (!v || T > 60) return [cx, cz];
    let mx = v[0] * T, mz = v[1] * T; if (mx * cx + mz * cz <= 0) return [cx, cz];
    const m = Math.hypot(mx, mz), cap = 1.5 * len; if (m > cap) { mx *= cap / m; mz *= cap / m; }
    return [mx, mz];
  };
  const [ax, az] = tangent(A), [bx, bz] = tangent(B), u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const d00 = 6 * u2 - 6 * u, d10 = 3 * u2 - 4 * u + 1, d01 = -6 * u2 + 6 * u, d11 = 3 * u2 - 2 * u;
  const x = h00 * A.x + h10 * ax + h01 * B.x + h11 * bx, z = h00 * A.z + h10 * az + h01 * B.z + h11 * bz;
  const dx = d00 * A.x + d10 * ax + d01 * B.x + d11 * bx, dz = d00 * A.z + d10 * az + d01 * B.z + d11 * bz;
  // standing still (at a gate): turn between the reported headings instead
  const hd = Math.hypot(dx, dz) / T > 0.5 ? Math.atan2(dx, -dz) / R : (A.hd ?? 0) + wrap((B.hd ?? A.hd ?? 0) - (A.hd ?? 0)) * u;
  let y: number, vy = 0;
  if (A.y === -2 && B.y === -2) y = -2;
  else if (A.y === -2 || B.y === -2) y = u < 0.5 ? A.y : B.y;   // taking off or landing: the fleet eases between ground and air
  else {
    const dy = B.y - A.y, cap = Math.max(30, 2 * Math.abs(dy)), m = (f: FlightFix) => Math.max(-cap, Math.min(cap, (f.vr ?? dy / T) * T)), ma = m(A), mb = m(B);
    y = h00 * A.y + h10 * ma + h01 * B.y + h11 * mb; vy = (d00 * A.y + d10 * ma + d01 * B.y + d11 * mb) / T;
  }
  return { x, z, y, hd: ((hd % 360) + 360) % 360, vy, coast: 0 };
}
