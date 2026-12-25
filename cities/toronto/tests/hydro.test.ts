import { describe, expect, it } from 'vitest';
import { decodePolyline, outageEvents, quadkey, tilesFor } from '../adapters/power/toronto-hydro.ts';

describe('Toronto Hydro outages (Kubra Storm Center)', () => {
  it('decodes the map\'s encoded lines', () => {
    // Google's own example
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  });
  it('names map tiles the way the map does', () => {
    expect(quadkey(3, 5, 3)).toBe('213');
    const t = tilesFor({ west: -79.64, south: 43.58, east: -79.11, north: 43.86 }, 10);
    expect(t.length).toBeGreaterThan(0); expect(t.every((q) => q.length === 10)).toBe(true);
  });
  it('turns each outage into an event with its area, customers, cause and restoration time', () => {
    const tile = { file_data: [
      { id: 'o1', desc: { cluster: false, n_out: 1, cust_a: { val: 312 }, cause: { 'EN-US': 'Equipment failure' }, etr: '2026-12-25T03:30:00Z', crew_status: 'On site', start_time: '2026-12-25T00:10:00Z' },
        geom: { p: ['_p~iF~ps|U'], a: ['_p~iF~ps|U_ulLnnqC_mqNvxq`@'] } },
      { id: 'c1', desc: { cluster: true, n_out: 4, cust_a: { val: 900 } }, geom: { p: ['_p~iF~ps|U'] } },
    ] };
    const [e, ...rest] = outageEvents([tile]);
    expect(rest).toHaveLength(0);   // a cluster stands for outages read at a closer zoom
    expect(e).toMatchObject({ id: 'toronto-hydro:o1', kind: 'power-outage', lat: 38.5, lon: -120.2, severity: 1, basis: 'observed' });
    expect(e.title).toBe('Power outage, 312 customers');
    expect(e.props).toMatchObject({ customers: 312, cause: 'Equipment failure', crew: 'On site', polygon: [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]] });
    expect(e.t).toBe(Date.parse('2026-12-25T00:10:00Z')); expect(e.props.restore).toBe(Date.parse('2026-12-25T03:30:00Z'));
  });
});
