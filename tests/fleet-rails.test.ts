import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Fleet } from '../web/src/live/fleet.ts';
import { CITY } from '../shared/city.ts';

// Fleet without WebGL: it only builds Three.js objects until something renders them.
const feed = (CITY.transit ?? []).find((f) => f.rails);
describe.skipIf(!feed)('streetcars on rails, in the fleet', () => {
  const en = { scene: new THREE.Scene(), city: { version: 'test', height: () => 0 }, casters: [] } as any;
  it("keeps a streetcar's very first report for its replay", () => {
    const f = new Fleet(en) as any, id = `transit-${feed!.id}:4500`;
    f.set({ id, kind: 'lightrail', source: `transit-${feed!.id}`, basis: 'observed', label: '504', lat: CITY.center.lat, lon: CITY.center.lon, heading: 90, t: 1000, props: { route: '504' } });
    expect(f.replays.get(id)?.fixes.length).toBe(1);
  });
});
