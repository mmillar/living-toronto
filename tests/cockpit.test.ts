import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cockpitSeat } from '../web/src/live/fleet.ts';

const plane = (hd: number, pitch = 0, roll = 0) => ({ kind: 'aircraft', model: 'narrow', x: 100, y: 500, z: 200, hd, pitch, roll }) as any;
const ahead = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);

describe('the cockpit view', () => {
  it('sits at the nose of a plane heading east and looks east', () => {
    const { p, q } = cockpitSeat(plane(90), 1), f = ahead(q);
    expect(p.x).toBeGreaterThan(100 + 19);   // a 737 is 39.5 m long: its nose about 20 m ahead of its middle
    expect(Math.abs(p.z - 200)).toBeLessThan(0.01); expect(p.y).toBeGreaterThan(500);
    expect(f.x).toBeCloseTo(1, 5); expect(f.z).toBeCloseTo(0, 5);
  });
  it('looks north when heading north, up when climbing', () => {
    expect(ahead(cockpitSeat(plane(0), 1).q).z).toBeCloseTo(-1, 5);   // north is -z
    expect(ahead(cockpitSeat(plane(0, 0.2), 1).q).y).toBeGreaterThan(0.15);
  });
  it('moves out with the plane when it is drawn bigger (zoomed out)', () => {
    expect(cockpitSeat(plane(90), 3).p.x - 100).toBeCloseTo((cockpitSeat(plane(90), 1).p.x - 100) * 3, 4);
  });
});
