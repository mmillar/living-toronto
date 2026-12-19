import { describe, expect, it } from 'vitest';
import { statusName } from '../server/src/adapters/transit/_gtfs.ts';

describe('GTFS-realtime stop status', () => {
  it('names the three VehicleStopStatus values and nothing else', () => {
    expect([0, 1, 2, undefined, 7].map(statusName)).toEqual(['arriving', 'stopped', 'moving', undefined, undefined]);
  });
});

import { vehicleKind } from '../server/src/adapters/transit/gtfs-rt.ts';
import { check, CITY } from '../shared/city.ts';

describe('vehicles on streetcar routes', () => {
  const rails = { vehicles: '^4[4-6]\\d\\d$' };
  it('draws a streetcar when its fleet number is a streetcar number', () => { expect(vehicleKind(0, '4508', rails)).toBe('lightrail'); });
  it('draws a replacement bus on a streetcar route as a bus', () => { expect(vehicleKind(0, '8700', rails)).toBe('bus'); });
  it('leaves other cities and other kinds alone', () => {
    expect(vehicleKind(0, '8700', undefined)).toBe('lightrail');
    expect(vehicleKind(3, '4508', rails)).toBe('bus');
    expect(vehicleKind(1, '5501', rails)).toBe('subway');
  });
});

describe('the "rails" setting of a transit feed', () => {
  const feed = (rails: unknown) => ({ ...CITY, transit: [{ id: 'x', name: 'X', vehicles: 'https://example.org/v.pb', rails }] });
  it('accepts a model, wire, a delay and a fleet-number pattern', () => {
    expect(() => check(feed({ model: 'flexity', wire: true, delayS: 90, vehicles: '^4[4-6]\\d\\d$' }), CITY.id)).not.toThrow();
  });
  it('rejects a delay outside 10 to 300 seconds', () => { expect(() => check(feed({ delayS: 5 }), CITY.id)).toThrow(/delayS/); });
  it('rejects a pattern that is not a regular expression', () => { expect(() => check(feed({ vehicles: '([' }), CITY.id)).toThrow(/vehicles/); });
});

import { withKey } from '../server/src/adapters/transit/gtfs-rt.ts';
describe('a feed that needs a key', () => {
  it('adds the key to the address', () => {
    expect(withKey('https://x.org/feed', 'K1')).toBe('https://x.org/feed?key=K1');
    expect(withKey('https://x.org/feed?a=1', 'K 2')).toBe('https://x.org/feed?a=1&key=K%202');
  });
  it('accepts a key name and several timetables in city.json', () => {
    const feed = (t: unknown) => ({ ...CITY, transit: [t] });
    expect(() => check(feed({ id: 'go', name: 'GO', vehicles: 'https://x.org/v', key: 'METROLINX_KEY', gtfs: ['https://x.org/a.zip', 'https://x.org/b.zip'], consists: [['^UP$', 'updmu', 3]] }), CITY.id)).not.toThrow();
    expect(() => check(feed({ id: 'go', name: 'GO', vehicles: 'https://x.org/v', key: 'not a name' }), CITY.id)).toThrow(/key/);
    expect(() => check(feed({ id: 'go', name: 'GO', vehicles: 'https://x.org/v', consists: [['(', 'x', 3]] }), CITY.id)).toThrow(/consists/);
  });
});

import { headsignFor, headsigns, stopNames } from '../server/src/adapters/transit/_gtfs.ts';
describe('names from the timetable', () => {
  it('reads where each trip is going', () => {
    expect(headsigns('route_id,service_id,trip_id,trip_headsign\n504,1,T1,504A King towards Dundas West Station\n504,1,T2,\n')).toEqual({ T1: { route: '504', headsign: '504A King towards Dundas West Station' } });
  });
  it("takes a trip's destination only when the live trip is on the same route", () => {
    const H = { T1: { route: '16', headsign: '16 McCowan towards Scarborough Centre' } };
    expect(headsignFor(H, 'T1', '512')).toBeUndefined(); expect(headsignFor(H, 'T1', '16')).toBe('16 McCowan towards Scarborough Centre');
  });
  it('reads stop names, quoted commas and all', () => {
    expect(stopNames('stop_id,stop_code,stop_name,stop_lat\n8778,1,"King St West at Spadina Ave, East Side",43.6\n9,2,Union Station,43.6\n')).toEqual({ '8778': 'King St West at Spadina Ave, East Side', '9': 'Union Station' });
  });
});

import { tripEnds } from '../server/src/adapters/transit/_gtfs.ts';
// just enough protobuf to write a TripUpdates feed in a test
const vint = (n: number) => { const b: number[] = []; do { let x = n & 127; n = Math.floor(n / 128); if (n) x |= 128; b.push(x); } while (n); return b; };
const fld = (no: number, v: Buffer | string | number) => typeof v === 'number' ? Buffer.from([...vint(no * 8), ...vint(v)]) : (() => { const d = Buffer.isBuffer(v) ? v : Buffer.from(v); return Buffer.concat([Buffer.from([...vint(no * 8 + 2), ...vint(d.length)]), d]); })();
describe('where a live trip ends', () => {
  it('is the last stop in its trip update', () => {
    const stu = (seq: number, stop: string) => fld(2, Buffer.concat([fld(1, seq), fld(4, stop)]));
    const tu = (trip: string, stops: [number, string][]) => fld(2, Buffer.concat([fld(1, 'e' + trip), fld(3, Buffer.concat([fld(1, fld(1, trip)), ...stops.map(([q, s]) => stu(q, s))]))]));
    const feed = Buffer.concat([fld(1, Buffer.concat([fld(1, '2.0')])), tu('T1', [[3, 'a'], [9, 'z'], [5, 'm']]), tu('T2', [])]);
    expect(tripEnds(feed)).toEqual({ T1: 'z' });
  });
});

import { routeKey } from '../server/src/adapters/transit/_gtfs.ts';
import { scrubKeys } from '../server/src/core/adapter.ts';
describe('lasting route ids and secret keys', () => {
  it('drops a timetable version from a route id', () => { expect([routeKey('11260127-LW'), routeKey('UP'), routeKey('504'), routeKey('2024-X')]).toEqual(['LW', 'UP', '504', '2024-X']); });
  it('never repeats a key in an error', () => { expect(scrubKeys('HTTP 403 for https://a.org/v?key=abc123&x=1 (key=zz9)')).toBe('HTTP 403 for https://a.org/v?key=…&x=1 (key=…)'); });
});

import { stopsMatch } from '../server/src/adapters/transit/_gtfs.ts';
describe("a feed whose stop ids are not the timetable's", () => {
  const S = { a: { name: 'A', lat: 43.65, lon: -79.38 }, b: { name: 'B', lat: 43.80, lon: -79.60 } };
  const v = (stop: string) => ({ lat: 43.6501, lon: -79.3801, stop });
  it('is trusted when most vehicles are near the stop their id names', () => { expect(stopsMatch(Array(30).fill(v('a')), S)).toBe(true); });
  it('is not trusted when most are kilometres away', () => { expect(stopsMatch([...Array(25).fill(v('b')), ...Array(5).fill(v('a'))], S)).toBe(false); });
  it('is given the benefit of the doubt with too few vehicles to judge', () => { expect(stopsMatch([v('b')], S)).toBe(true); });
});
