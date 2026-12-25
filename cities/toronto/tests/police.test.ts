import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryOf, policeEvents } from '../adapters/safety/police.ts';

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

  it('shows a call for an hour from its time', () => {
    expect(policeEvents([call({ OCCURRENCE_TIME: NOW - 70 * 60e3 })], NOW)).toHaveLength(0);
    const [e] = policeEvents([call({})], NOW); expect(e.expires).toBe(NOW - 10 * 60e3 + 3600e3);
  });
});
