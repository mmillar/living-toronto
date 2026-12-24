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
