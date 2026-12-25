import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import { CITY } from '../../../shared/city.ts';
import { U } from '../engine/env.ts';
import { rasterize } from './outage-scene.ts';
import { jamMap } from './police-scene.ts';

/**
 * A map over the city (about 50 m a pixel) of what live events do to it, read by the shaders (U.uOut): red where the
 * power is out (windows and street lamps go dark), green where traffic is slowed (the street traffic thickens and
 * crawls). Outages set the first, police calls the second; it is drawn again only when either changes.
 */
const N = 2048;
type Ring = [number, number][]; type Circle = { x: number; z: number; r: number };
class CityMap {
  private tex = new THREE.DataTexture(new Uint8Array(N * N * 2), N, N, THREE.RGFormat, THREE.UnsignedByteType);
  private power: Ring[] = []; private jam: Circle[] = []; private key = '';
  constructor() { this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; U.uOut.value = this.tex; }
  setPower(rings: Ring[]) { this.power = rings; this.draw(); }
  setJam(circles: Circle[]) { this.jam = circles; this.draw(); }
  private draw() {
    const key = JSON.stringify([this.power.map((r) => r.map((p) => p.map(Math.round))), this.jam.map((c) => [Math.round(c.x), Math.round(c.z), Math.round(c.r)])]); if (key === this.key) return; this.key = key;
    const B = CITY.bounds, box = { x0: toX(B.west), x1: toX(B.east), z0: toZ(B.north), z1: toZ(B.south) }, on = this.power.length + this.jam.length > 0;
    const r = rasterize(this.power, box, N, N), g = jamMap(this.jam, box, N, N), d = this.tex.image.data as Uint8Array;
    for (let i = 0; i < N * N; i++) { d[i * 2] = r[i]; d[i * 2 + 1] = g[i]; }
    this.tex.needsUpdate = true; U.uOutBox.value.set(box.x0, box.z0, on ? 1 / (box.x1 - box.x0) : 0, 1 / (box.z1 - box.z0));
  }
}
export const cityMap = new CityMap();
