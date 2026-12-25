import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import { CITY } from '../../../shared/city.ts';
import { U } from '../engine/env.ts';
import { powerBox, rasterize } from './outage-scene.ts';
import { jamMap } from './police-scene.ts';

/**
 * Maps of what live events do to the city, read by the shaders. Where the power is out (U.uPower), over just the
 * outages' areas so a narrow one stays sharp: windows and street lamps go dark there. Where traffic is slowed round a
 * police call (U.uJam), over the whole city, soft at about 90 m a pixel: the street traffic thickens and crawls there.
 * Each is drawn again only when its events change.
 */
const NP = 1024, NJ = 1024;
type Ring = [number, number][]; type Circle = { x: number; z: number; r: number };
const tex = (n: number) => { const t = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; return t; };
class CityMap {
  private power = tex(NP); private jam = tex(NJ); private pk = ''; private jk = '';
  constructor() { U.uPower.value = this.power; U.uJam.value = this.jam; }
  setPower(rings: Ring[]) {
    const k = JSON.stringify(rings.map((r) => r.map((p) => p.map(Math.round)))); if (k === this.pk) return; this.pk = k;
    if (!rings.length) { U.uPowerBox.value.set(0, 0, 0, 0); return; }
    const box = powerBox(rings, 60); (this.power.image.data as Uint8Array).set(rasterize(rings, box, NP, NP)); this.power.needsUpdate = true;
    U.uPowerBox.value.set(box.x0, box.z0, 1 / (box.x1 - box.x0), 1 / (box.z1 - box.z0));
  }
  setJam(circles: Circle[]) {
    const k = JSON.stringify(circles.map((c) => [Math.round(c.x), Math.round(c.z), Math.round(c.r)])); if (k === this.jk) return; this.jk = k;
    if (!circles.length) { U.uJamBox.value.set(0, 0, 0, 0); return; }
    const B = CITY.bounds, box = { x0: toX(B.west), x1: toX(B.east), z0: toZ(B.north), z1: toZ(B.south) };
    (this.jam.image.data as Uint8Array).set(jamMap(circles, box, NJ, NJ)); this.jam.needsUpdate = true;
    U.uJamBox.value.set(box.x0, box.z0, 1 / (box.x1 - box.x0), 1 / (box.z1 - box.z0));
  }
}
export const cityMap = new CityMap();
