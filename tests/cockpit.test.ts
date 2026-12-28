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

import { driverSeat, frontOf } from '../web/src/live/fleet.ts';
describe('the driver’s seat', () => {
  it('is at the front, at a driver’s eye height, looking the way it goes', () => {
    const { p, q } = driverSeat('lightrail', 50, 0.25, 80, 1, 0, 1), f = ahead(q);
    expect(p.x).toBeGreaterThan(50); expect(p.x).toBeLessThan(51.5); expect(p.z).toBeCloseTo(80, 5);
    expect(p.y).toBeGreaterThan(2); expect(p.y).toBeLessThan(3.5);
    expect(f.x).toBeCloseTo(1, 5); expect(f.z).toBeCloseTo(0, 5);
    expect(ahead(driverSeat('bus', 0, 0, 0, 0, -3, 1).q).z).toBeCloseTo(-1, 5);   // northward, whatever the length of the direction
  });
  it('sits higher on a ferry than on a bus', () => {
    expect(driverSeat('ferry', 0, 0, 0, 1, 0, 1).p.y).toBeGreaterThan(driverSeat('bus', 0, 0, 0, 1, 0, 1).p.y + 2);
  });
  it('a bus drawn from its middle has its front half its length ahead, the way it heads', () => {
    const [x, z] = frontOf({ x: 10, z: 20, hd: 90 } as any, 12, 1); expect(x).toBeCloseTo(16, 5); expect(z).toBeCloseTo(20, 5);
    const [nx, nz] = frontOf({ x: 10, z: 20, hd: 0 } as any, 12, 2); expect(nx).toBeCloseTo(10, 5); expect(nz).toBeCloseTo(8, 5);
  });
});
