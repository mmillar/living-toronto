import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Fleet } from '../web/src/live/fleet.ts';
import type { Entity } from '../shared/model.ts';

// Fleet without WebGL, as in fleet-rails.test.ts; the ground stands 173 m up, as at Pearson
const en = { scene: new THREE.Scene(), city: { version: 'test', height: () => 173 }, casters: [] } as any;
const parked = (t = 1000): Entity => ({ id: 'parked:aircraft:a', kind: 'aircraft', source: 'aircraft', basis: 'estimated', label: 'Air Canada 101', lat: 43.68, lon: -79.62, alt: 173, heading: 237, speed: 0, t, props: { parked: true, live: 'aircraft:a', since: t, onGround: true } });

describe('parked planes in the fleet', () => {
  it('stands a parked plane off the flight clock, so dropping it removes it at once', () => {
    const f = new Fleet(en) as any;
    f.set(parked()); expect(f.flights.has('parked:aircraft:a')).toBe(false);
    f.drop('parked:aircraft:a'); expect(f.tracks.has('parked:aircraft:a')).toBe(false); expect(f.dying.has('parked:aircraft:a')).toBe(false);
  });

  it('parks, clears and parks again at a gate and the plane is still there', () => {
    const f = new Fleet(en) as any;
    f.set(parked(1000)); f.drop('parked:aircraft:a'); f.set(parked(9000));
    expect(f.tracks.has('parked:aircraft:a')).toBe(true); expect(f.dying.has('parked:aircraft:a')).toBe(false);
  });

  it('stands a parked plane on the ground from the start, fully drawn, so nothing rises or fades in at the hand-off', () => {
    const f = new Fleet(en) as any; f.set(parked());
    const t = f.tracks.get('parked:aircraft:a'); expect(t.y).toBeCloseTo(173.1, 3); expect(t.fade).toBe(1); expect(t.hd).toBe(237);
  });
});
