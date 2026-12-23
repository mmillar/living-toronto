import { describe, expect, it } from 'vitest';
import type { Entity } from '../shared/model.ts';
import { Parked, type ParkedRow } from '../server/src/adapters/air/_parked.ts';

const AIRPORT = { lat: 43.6777, lon: -79.6248 }, H = 3600e3;
/** a point `m` metres north of the airport's centre */
const north = (m: number) => AIRPORT.lat + m / 111_320;
const ac = (id: string, o: { lat?: number; lon?: number; speed?: number; onGround?: boolean; alt?: number; t?: number; heading?: number } = {}): Entity => ({
  id, kind: 'aircraft', source: 'aircraft', basis: 'observed', label: 'Air Canada 101',
  lat: o.lat ?? north(500), lon: o.lon ?? AIRPORT.lon, alt: o.alt ?? 173, heading: o.heading ?? 237, speed: o.speed ?? 0, t: o.t ?? 0,
  props: { onGround: o.onGround ?? true, type: 'B738', typeName: 'Boeing 737-800', callsign: 'ACA101' },
});

/** three still reports, 5 s apart, ending at t: what a plane at a stand sends before it turns its transponder off */
const stand = (p: Parked, make: (t: number) => Entity[], t = 0, o: { hex?: Map<string, string> } = {}) => { for (const k of [t - 10e3, t - 5e3, t]) p.update(make(k), k, o); };

describe('parked aircraft, from their last ADS-B report', () => {
  it('parks only a plane seen standing still in three separate reports, not one caught stopped once', () => {
    const p = new Parked(AIRPORT);
    p.update([ac('aircraft:x', { t: 0 })], 0); p.update([ac('aircraft:x', { t: 5e3 })], 5e3);
    expect(p.update([], 10e3)).toEqual([]);                                                    // two reports: not yet
    const q = new Parked(AIRPORT);
    q.update([ac('aircraft:x', { t: 0 })], 0); q.update([ac('aircraft:x', { t: 0 })], 5e3); q.update([ac('aircraft:x', { t: 0 })], 10e3);
    expect(q.update([], 15e3)).toEqual([]);                                                    // one report seen three times
  });

  it('never parks a plane creeping along, even slowly, nor one that moved between its still reports', () => {
    const p = new Parked(AIRPORT);
    for (const t of [0, 5e3, 10e3]) p.update([ac('aircraft:x', { t, speed: 1.4 })], t);
    expect(p.update([], 15e3)).toEqual([]);
    const q = new Parked(AIRPORT);
    for (const [t, m] of [[0, 500], [5e3, 540], [10e3, 580]]) q.update([ac('aircraft:x', { t, lat: north(m) })], t);
    expect(q.update([], 15e3)).toEqual([]);
  });

  it('parks a plane that drops out after stopping on the ground at the airport', () => {
    const p = new Parked(AIRPORT), t0 = 1_000_000;
    stand(p, (t) => [ac('aircraft:c01e11', { t })], t0);
    const out = p.update([], t0 + 5e3);
    expect(out).toHaveLength(1);
    const e = out[0];
    expect(e.id).toBe('parked:aircraft:c01e11');
    expect(e.kind).toBe('aircraft'); expect(e.basis).toBe('estimated');
    expect(e.props).toMatchObject({ parked: true, live: 'aircraft:c01e11', since: t0, type: 'B738', typeName: 'Boeing 737-800', onGround: true });
    expect([e.lat, e.lon, e.heading, e.label, e.speed]).toEqual([north(500), AIRPORT.lon, 237, 'Air Canada 101', 0]);
  });

  it('does not park a plane that drops out in the air, while taxiing, or away from the airport', () => {
    for (const a of [ac('aircraft:a', { onGround: false, alt: 900 }), ac('aircraft:b', { speed: 8 }), ac('aircraft:c', { lat: north(6000) })]) {
      const p = new Parked(AIRPORT); stand(p, (t) => [{ ...a, t }]); expect(p.update([], 5e3)).toEqual([]);
    }
  });

  it('never parks a plane standing on a runway (holding before take-off), only beside one', () => {
    // a north-south runway through the point 500 m north of the airport; 60 m east is off it
    const rw: [number, number, number, number][] = [[north(-1000), AIRPORT.lon, north(2000), AIRPORT.lon]], east = (m: number) => AIRPORT.lon + m / (111_320 * Math.cos((AIRPORT.lat * Math.PI) / 180));
    const p = new Parked(AIRPORT, { runways: rw }); stand(p, (t) => [ac('aircraft:on', { lon: east(10), t }), ac('aircraft:off', { lon: east(60), lat: north(900), t })]);
    expect(p.update([], 5e3).map((e) => e.id)).toEqual(['parked:aircraft:off']);
  });

  it('clears a parked plane when the same plane reports again', () => {
    const p = new Parked(AIRPORT); stand(p, (t) => [ac('aircraft:x', { t })]); expect(p.update([], 5e3)).toHaveLength(1);
    expect(p.update([ac('aircraft:x', { speed: 3, t: 9e3 })], 10e3)).toEqual([]);
  });

  it('clears a parked plane when the same aircraft reports again under another id (same hex)', () => {
    const p = new Parked(AIRPORT);
    stand(p, (t) => [ac('aircraft:c01e11', { t })], 0, { hex: new Map([['aircraft:c01e11', 'c01e11']]) }); p.update([], 5e3);
    // its callsign no longer looks like an airline's, so it is published under a private id, far from the stand
    expect(p.update([ac('aircraft:9f3a2b1c00', { lat: north(3000), onGround: false, alt: 600, speed: 80 })], 10e3, { hex: new Map([['aircraft:9f3a2b1c00', 'c01e11']]) })).toEqual([]);
  });

  it('never parks, or keeps parked, a plane withheld for privacy', () => {
    const p = new Parked(AIRPORT), hex = new Map([['aircraft:x', 'abc123']]);
    stand(p, (t) => [ac('aircraft:x', { t })], 0, { hex });
    expect(p.update([], 5e3, { withheld: new Set(['abc123']) })).toEqual([]);        // withheld this poll: not parked
    const q = new Parked(AIRPORT); stand(q, (t) => [ac('aircraft:x', { t })], 0, { hex }); expect(q.update([], 5e3)).toHaveLength(1);
    expect(q.update([], 10e3, { withheld: new Set(['abc123']) })).toEqual([]);        // withheld later: no longer shown
  });

  it('clears a parked plane when another reports within 25 m, not at 40 m', () => {
    const p = new Parked(AIRPORT); stand(p, (t) => [ac('aircraft:x', { t })]); p.update([], 5e3);
    expect(p.update([ac('aircraft:other', { lat: north(540), speed: 5 })], 10e3)).toHaveLength(1);
    expect(p.update([ac('aircraft:other', { lat: north(520), speed: 5 })], 15e3)).toEqual([]);
  });

  it('clears a parked plane 36 hours after its last report', () => {
    const p = new Parked(AIRPORT); stand(p, (t) => [ac('aircraft:x', { t })]); p.update([], 5e3);
    expect(p.update([], 36 * H - 1)).toHaveLength(1);
    expect(p.update([], 36 * H + 1)).toEqual([]);
  });

  it('parks, clears and parks again without a second copy', () => {
    const p = new Parked(AIRPORT);
    stand(p, (t) => [ac('aircraft:x', { t })]); p.update([], 5e3); stand(p, (t) => [ac('aircraft:x', { t })], 30e3);
    const out = p.update([], 35e3);
    expect(out).toHaveLength(1); expect(out[0].props.since).toBe(30e3);
  });

  it('a plane parking where another was parked takes its place, live or from saved rows', () => {
    const p = new Parked(AIRPORT);
    stand(p, (t) => [ac('aircraft:old', { t })]); p.update([], 5e3);                                    // parked, departure missed
    stand(p, (t) => [ac('aircraft:new', { lat: north(510), t })], 30e3);
    expect(p.update([], 35e3).map((e) => e.id)).toEqual(['parked:aircraft:new']);
    const q = new Parked(AIRPORT), row = (id: string, t: number): ParkedRow => ({ t, id, lat: north(500), lon: AIRPORT.lon, alt: 173, heading: 90, speed: 0, label: id, ground: true });
    q.seed([H - 30e3, H - 15e3, H].map((t) => row('aircraft:old', t)).concat([2 * H - 30e3, 2 * H - 15e3, 2 * H].map((t) => row('aircraft:new', t))), 3 * H);
    expect(q.update([], 3 * H).map((e) => e.id)).toEqual(['parked:aircraft:new']);
  });

  it('seeds from saved rows: the planes whose last row was parked at the airport, seen in the last 36 hours', () => {
    const now = 100 * H, row = (id: string, t: number, o: Partial<ParkedRow> = {}): ParkedRow => ({ t, id, lat: north(500), lon: AIRPORT.lon, alt: 173, heading: 90, speed: 0, label: id, type: 'A321', ground: true, ...o });
    const p = new Parked(AIRPORT);
    p.seed([
      row('aircraft:a', now - 3 * H, { speed: 9 }), ...[30e3, 15e3, 0].map((s) => row('aircraft:a', now - 2 * H - s)),   // taxied in, then parked
      ...[30e3, 15e3, 0].map((s) => row('aircraft:b', now - 2 * H - s)), row('aircraft:b', now - H, { ground: false, alt: 900, speed: 80 }),  // parked, then flew away
      ...[30e3, 15e3, 0].map((s) => row('aircraft:c', now - 40 * H - s)),                                 // parked too long ago
      row('aircraft:d', now - 2 * H - 30e3, { speed: 9, lat: north(1500) }), row('aircraft:d', now - 2 * H, { lat: north(1500) }),   // stopped once, then lost
    ], now);
    const out = p.update([], now);
    expect(out.map((e) => e.id)).toEqual(['parked:aircraft:a']);
    expect(out[0].props).toMatchObject({ since: now - 2 * H, type: 'A321', parked: true });
  });

  it('seeds from saved frames in short windows over the last 36 hours, without blocking', async () => {
    const now = 100 * H, windows: [number, number][] = [], row = (id: string, t: number): ParkedRow => ({ t, id, lat: north(500), lon: AIRPORT.lon, alt: 173, heading: 90, speed: 0, label: id, ground: true });
    const saved = ([['aircraft:a', 30 * H], ['aircraft:b', 2 * H], ['aircraft:old', 40 * H]] as [string, number][]).flatMap(([id, ago]) => [30e3, 15e3, 0].map((s) => row(id, now - ago - s)));
    const p = new Parked(AIRPORT);
    await p.seedFrom((from, to, each) => { windows.push([from, to]); for (const r of saved) if (r.t >= from && r.t <= to) each(r); }, now);
    expect(Math.min(...windows.map((w) => w[0]))).toBeGreaterThanOrEqual(now - 36 * H);
    expect(Math.max(...windows.map((w) => w[1] - w[0]))).toBeLessThanOrEqual(1800e3);
    expect(p.update([], now).map((e) => e.id).sort()).toEqual(['parked:aircraft:b']);   // a and b share a stand: the later one stands there
  });
});
