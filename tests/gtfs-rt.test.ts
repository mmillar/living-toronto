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
