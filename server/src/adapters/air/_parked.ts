import { distM } from '../../core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';

/** One aircraft in a saved frame, as the warm start reads it. */
export interface ParkedRow { t: number; id: string; lat: number; lon: number; alt: number; heading: number; speed: number; label: string; type?: string; ground: boolean }

/**
 * Aircraft parked at the airport. A plane that stops on the ground there and turns its transponder off drops out of the
 * live feed; it stays here, at its last reported position and heading, until the same plane reports again, another
 * reports where it stands, or 36 hours pass. Each poll's live aircraft go in; the parked set comes out.
 */
export class Parked {
  private last = new Map<string, Entity>();
  private parked = new Map<string, Entity>();
  private radiusM: number; private stillMps: number; private clearM: number; private maxAgeMs: number;
  constructor(private airport: { lat: number; lon: number }, o: { radiusM?: number; stillMps?: number; clearM?: number; maxAgeMs?: number } = {}) {
    this.radiusM = o.radiusM ?? 4000; this.stillMps = o.stillMps ?? 1.5; this.clearM = o.clearM ?? 25; this.maxAgeMs = o.maxAgeMs ?? 36 * 3600e3;
  }
  private still(lat: number, lon: number, ground: boolean, speed: number | undefined) {
    return ground && (speed ?? 0) < this.stillMps && distM(lat, lon, this.airport.lat, this.airport.lon) < this.radiusM;
  }
  private park(e: Entity) {
    // one plane to a stand: the later of two parked in the same place is the one there now
    for (const [id, p] of this.parked) if (id !== e.id && distM(e.lat, e.lon, p.lat, p.lon) < this.clearM) { if (p.t > e.t) return; this.parked.delete(id); }
    this.parked.set(e.id, {
      id: 'parked:' + e.id, kind: e.kind, source: e.source, basis: 'estimated', label: e.label,
      lat: e.lat, lon: e.lon, alt: e.alt, heading: e.heading, speed: 0, t: e.t,
      props: { ...e.props, onGround: true, parked: true, live: e.id, since: e.t },
    });
  }
  /** The parked set after a poll that reported these live aircraft. */
  update(live: Entity[], now: number): Entity[] {
    const ids = new Set(live.map((e) => e.id));
    for (const [id, e] of this.last) if (!ids.has(id) && this.still(e.lat, e.lon, e.props.onGround === true, e.speed)) this.park(e);
    for (const [id, p] of this.parked)
      if (ids.has(id) || now - p.t > this.maxAgeMs || live.some((e) => distM(e.lat, e.lon, p.lat, p.lon) < this.clearM)) this.parked.delete(id);
    this.last = new Map(live.filter((e) => e.kind === 'aircraft').map((e) => [e.id, e]));
    return [...this.parked.values()];
  }
  /** Planes parked in saved frames (oldest first) and not seen since: each one's last row decides. */
  seed(rows: ParkedRow[], now: number) {
    const lastRow = new Map<string, ParkedRow>(); for (const r of rows) lastRow.set(r.id, r);
    for (const r of [...lastRow.values()].sort((a, b) => a.t - b.t)) {
      if (now - r.t > this.maxAgeMs || !this.still(r.lat, r.lon, r.ground, r.speed)) continue;
      this.park({ id: r.id, kind: 'aircraft', source: 'aircraft', basis: 'observed', label: r.label, lat: r.lat, lon: r.lon, alt: r.alt, heading: r.heading < 0 ? undefined : r.heading, speed: r.speed, t: r.t, props: { type: r.type, onGround: true } });
    }
  }
}
