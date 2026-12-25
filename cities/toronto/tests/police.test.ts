import { describe, expect, it } from 'vitest';
import { CATEGORIES, carsAt, categoryOf, durationFor, policeEvents, trackCalls } from '../adapters/safety/police.ts';

const NOW = Date.UTC(2026, 11, 25, 1, 0, 0);
const call = (o: Record<string, unknown>) => ({ attributes: { OBJECTID: 1, OCCURRENCE_TIME: NOW - 10 * 60e3, DIVISION: 'D14', LATITUDE: 43.6551, LONGITUDE: -79.4012, CALL_TYPE_CODE: 'X', CALL_TYPE: 'THEFT', CROSS_STREETS: 'OXFORD ST - COLLEGE ST', ...o } });

describe('Toronto Police calls, in general categories', () => {
  it('puts each kind of call in one of five categories, from urgent to assistance', () => {
    const c = (t: string) => categoryOf(t);
    expect(['PERSON WITH A GUN', 'PERSON WITH A KNIFE', 'SHOOTING', 'STABBING'].map(c)).toEqual([1, 1, 1, 1]);
    expect(['ASSAULT JUST OCCURRED', 'ASSAULT', 'FIGHT', 'ROBBERY', 'MISSING CHILD'].map(c)).toEqual([2, 2, 2, 2, 2]);
    expect(['BREAK & ENTER IN PROGRESS', 'ATTEMPT BREAK & ENTER', 'BREAK & ENTER', 'THEFT IN PROGRESS', 'THEFT JUST OCCURRED'].map(c)).toEqual([3, 3, 3, 3, 3]);
    expect(['PERSONAL INJURY COLLISION', 'PROPERTY DAMAGE COLLISION', 'FAIL TO REMAIN PROPERTY DAMAGE COLLISION', 'IMPAIRED DRIVER', 'HAZARD', 'TRAFFIC OBSTRUCT'].map(c)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(['DISORDERLIES', 'DISPUTE', 'UNKNOWN TROUBLE', 'SEE AMBULANCE', 'FIRE', 'FIRE ALARM', 'ARREST', 'HOLDING ONE WITH TROUBLE', 'THEFT', 'FRAUD', 'TRESPASS', 'INDECENT EXPOSURE JUST OCCURRED'].map(c)).toEqual(Array(12).fill(5));
    expect(c('SOMETHING NEW')).toBe(5);
    expect(CATEGORIES.map((k) => k.cars)).toEqual([5, 4, 3, 2, 1]);
  });

  it('sends only the category, never the kind of call', () => {
    const [e] = policeEvents([call({ CALL_TYPE: 'PERSON WITH A KNIFE', CALL_TYPE_CODE: 'PERKN' })], NOW);
    expect(e.kind).toBe('police'); expect(e.title).toBe('Urgent risk to public safety');
    expect(e.props).toMatchObject({ category: 1, cars: 5, division: 'Division 14' });
    expect(JSON.stringify(e)).not.toMatch(/KNIFE|PERKN/i);
  });

  it('blurs where the two most serious categories are, to the middle of a 250 m square, without their cross streets', () => {
    const [e] = policeEvents([call({ CALL_TYPE: 'FIGHT' })], NOW);
    expect(e.props.crossStreets).toBeUndefined(); expect(e.place).toBe('Division 14');
    const [f] = policeEvents([call({ CALL_TYPE: 'FIGHT', LATITUDE: 43.65511, LONGITUDE: -79.40121 })], NOW);
    expect([f.lat, f.lon]).toEqual([e.lat, e.lon]);   // two nearby calls land on the same spot
    expect(Math.abs(e.lat! - 43.6551) * 111_320).toBeLessThan(250); expect(e.lat).not.toBe(43.6551);
    const [g] = policeEvents([call({ CALL_TYPE: 'THEFT' })], NOW);
    expect([g.lat, g.lon]).toEqual([43.6551, -79.4012]); expect(g.place).toBe('Oxford St at College St');
  });

  it('shows a call for as long as its drawn length, and no longer than it stays in the feed', () => {
    // a public assistance call, no lengths measured yet: at most about an hour, so after three it is gone
    expect(policeEvents([call({ OCCURRENCE_TIME: NOW - 3 * 3600e3 })], NOW)).toHaveLength(0);
    const [e] = policeEvents([call({})], NOW); expect(e.expires).toBe(NOW - 10 * 60e3 + durationFor(e.id, 5, {}));
  });

  it('learns how long calls last from those that leave the feed early, not those that only age out', () => {
    const t0 = NOW - 4 * 3600e3;
    let st = trackCalls({}, [{ id: 'a', t: NOW - 40 * 60e3, cat: 4 }, { id: 'b', t: t0, cat: 5 }, { id: 'c', t: NOW - 20 * 60e3, cat: 5 }], NOW);
    expect(st.closed).toEqual([]);
    // two minutes later 'a' has gone while older 'b' is still listed: closed, after 42 minutes. 'c' is still open.
    st = trackCalls(st.seen, [{ id: 'b', t: t0, cat: 5 }, { id: 'c', t: NOW - 20 * 60e3, cat: 5 }], NOW + 120e3);
    expect(st.closed).toEqual([{ cat: 4, ms: 42 * 60e3 }]);
    // then 'b', the oldest, goes: it aged out of the feed's window, so its length is unknown and not learned
    st = trackCalls(st.seen, [{ id: 'c', t: NOW - 20 * 60e3, cat: 5 }], NOW + 240e3);
    expect(st.closed).toEqual([]); expect(Object.keys(st.seen)).toEqual(['c']);
  });

  it('draws each call\'s length from those measured for its category, the same each time', () => {
    const seen = { 4: Array.from({ length: 20 }, (_, i) => (20 + i * 3) * 60e3) };   // 20 to 77 minutes
    const d = durationFor('toronto-police:1', 4, seen);
    expect(d).toBe(durationFor('toronto-police:1', 4, seen)); expect(d).toBeGreaterThanOrEqual(20 * 60e3); expect(d).toBeLessThanOrEqual(77 * 60e3);
    const many = new Set(Array.from({ length: 40 }, (_, i) => durationFor('toronto-police:' + i, 4, seen))); expect(many.size).toBeGreaterThan(5);
    // too few measured: the starting guess for the category, more serious calls lasting longer
    const g = (c: number) => [0, 1, 2, 3].map((i) => durationFor('k' + i, c, {})).reduce((a, v) => a + v) / 4;
    expect(g(1)).toBeGreaterThan(g(5));
  });

  it('has its cars leave one by one over the second half of the call', () => {
    expect([0, 0.4, 0.5, 0.7, 0.9, 0.99].map((f) => carsAt(5, f * 100, 100))).toEqual([5, 5, 5, 3, 1, 1]);
    expect(carsAt(1, 90, 100)).toBe(1);
  });

  it('carries the streets near it, for where its cars stand', () => {
    const near = (lat: number, lon: number, r: number) => [[lat, lon, r]];   // the point and reach asked for
    const [e] = policeEvents([call({})], NOW, {}, near);
    expect(e.props.roads).toEqual([[43.6551, -79.4012, 120]]);
  });

  it('names the call for kinds that are not distressing, and only its category for the rest', () => {
    const named = (t: string) => policeEvents([call({ CALL_TYPE: t })], NOW)[0];
    const e = named('PROPERTY DAMAGE COLLISION');
    expect(e.title).toBe('Property damage collision'); expect(e.props).toMatchObject({ summary: 'Property damage collision', categoryName: 'Road safety', category: 4 });
    for (const t of ['HAZARD', 'THEFT', 'BREAK & ENTER IN PROGRESS', 'FIRE ALARM', 'SEE AMBULANCE', 'FRAUD']) expect(named(t).props.summary).toBeDefined();
    // distressing or personal: the category only, and the kind of call never sent
    for (const t of ['DISORDERLIES', 'DISPUTE', 'UNKNOWN TROUBLE', 'HOLDING ONE WITH TROUBLE', 'ARREST', 'INDECENT EXPOSURE JUST OCCURRED', 'ASSAULT', 'PERSON WITH A GUN', 'MISSING CHILD', 'SOMETHING NEW']) {
      const x = named(t); expect(x.props.summary).toBeUndefined(); expect(x.title).toBe(x.props.categoryName); expect(JSON.stringify(x)).not.toContain(t);
    }
  });

  it('moves a call on an expressway onto it, and offers its cars the expressway', () => {
    const asked: unknown[] = [];
    const near = (lat: number, lon: number, r: number, hw?: boolean) => { asked.push(hw); return [[lat, lon]]; };
    const snap = (names: string[], lat: number, lon: number) => (names[0] === 'DON VALLEY PARKWAY S' ? ([43.68, -79.36] as [number, number]) : undefined);
    const [e] = policeEvents([call({ CALL_TYPE: 'HAZARD', CROSS_STREETS: 'DON VALLEY PARKWAY S - BAYVIEW BLOOR DVP S RAMP' })], NOW, {}, near, snap);
    expect([e.lat, e.lon]).toEqual([43.68, -79.36]); expect(asked).toEqual([true]);
    const [f] = policeEvents([call({ CALL_TYPE: 'HAZARD' })], NOW, {}, near, snap);
    expect([f.lat, f.lon]).toEqual([43.6551, -79.4012]); expect(asked).toEqual([true, false]);
  });

  it('learns nothing from calls that left while it was not looking (a restart)', () => {
    const st = trackCalls({}, [{ id: 'a', t: NOW - 40 * 60e3, cat: 4 }, { id: 'b', t: NOW - 3 * 3600e3, cat: 5 }], NOW);
    // an hour later, 'a' has gone: it may have closed any time in that hour, so its length is not known
    expect(trackCalls(st.seen, [{ id: 'b', t: NOW - 3 * 3600e3, cat: 5 }], NOW + 3600e3, st.at).closed).toEqual([]);
    expect(trackCalls(st.seen, [{ id: 'b', t: NOW - 3 * 3600e3, cat: 5 }], NOW + 120e3, st.at).closed).toEqual([{ cat: 4, ms: 42 * 60e3 }]);
  });
});

