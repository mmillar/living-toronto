import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { Engine } from '../engine/engine.ts';
import { cityMap } from './citymap.ts';
import { lineSpots, parkHeading, parkTrucks, placeTrucks, type Spot } from './fire-scene.ts';
import { layer } from './layers.ts';
import { Batch, MODELS } from './models.ts';
import { carModels, laneLine, type CarModel } from './police-scene.ts';
import type { Live } from './store.ts';

/**
 * The police cars at each call: exactly as many as the call has now (its category's usual number, leaving one by one
 * as it winds down), Toronto Police cruisers or, for Highway Patrol, traffic scout cars. Each stands in the free lane
 * spot nearest the call on the streets sent with it, lined up with the street; one with no street spot falls back to a
 * short row turned clear of buildings. Round each call the street traffic thickens and slows, more for more cars.
 */
const MODELS_USED: CarModel[] = ['tpsSedan', 'tpsSuv', 'tpsTraffic'];
export class PoliceCars {
  private group = new THREE.Group(); private batch = new Map<CarModel, Batch>(); private dirty = true; private built = -1; private builtAt = 0;
  constructor(private en: Engine, private live: Live) {
    en.scene.add(this.group);
    for (const k of MODELS_USED) this.batch.set(k, new Batch(MODELS[k].geo, false, this.group, (o) => this.en.casters.push(o), 16));
    live.onEvents.push(() => (this.dirty = true));
  }
  update() {
    const city = this.en.city, now = performance.now(), on = layer('police').on;
    if (city.built !== this.built && now - this.builtAt > 500) { this.built = city.built; this.builtAt = now; this.dirty = true; }
    if (!this.dirty && on === this.group.visible) return; this.dirty = false; this.group.visible = on;
    const m = new THREE.Matrix4(), rot = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), jams: { x: number; z: number; r: number }[] = []; let seed = 0;
    if (on) for (const ev of this.live.events.values()) {
      if (ev.kind !== 'police' || ev.lat == null || ev.lon == null) continue;
      const x = toX(ev.lon), z = toZ(ev.lat), n = Math.max(1, Number(ev.props.cars) || 1), models = carModels(n, String(ev.props.division ?? ''), ev.id), lengths = models.map((k) => MODELS[k].len);
      const near = city.boxesNear(x, z, 150), blocked = (bx: number, bz: number) => near.some((b) => bx > b[0] - 1.2 && bx < b[2] + 1.2 && bz > b[1] - 1.2 && bz < b[3] + 1.2);
      // the lanes either side of each nearby street, nearest the call first
      const roads = ((ev.props as { roads?: number[][] }).roads ?? []).map((l) => { const o: [number, number][] = []; for (let k = 0; k + 1 < l.length; k += 2) o.push([toX(l[k + 1]), toZ(l[k])]); return o; });
      const spots: Spot[] = roads.flatMap((r) => [3.2, -3.2].flatMap((off) => lineSpots(laneLine(r, off), blocked))).filter((p) => Math.hypot(p.x - x, p.z - z) < 120);
      const got = spots.length ? placeTrucks(lengths.map((len) => ({ len })), spots, [x - 1, z - 1, x + 1, z + 1]) : lengths.map(() => null);
      // any without a street spot: a short row at the call, turned clear of buildings
      const rest = got.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
      if (rest.length) { const L = rest.map((i) => lengths[i]), h = parkHeading(L, 0, (dx, dz) => blocked(x + dx, z + dz)); parkTrucks(L, h).forEach((p, k) => (got[rest[k]] = { x: x + p.x, z: z + p.z, heading: p.heading })); }
      got.forEach((p, i) => {
        if (!p) return; at.set(p.x, Math.max(0, city.height(p.x, p.z)), p.z); rot.setFromAxisAngle(up, (-p.heading * Math.PI) / 180); m.compose(at, rot, one);
        this.batch.get(models[i])!.add(m, WHITE, (seed++ * 0.37) % 1, 0);
      });
      jams.push({ x, z, r: 60 + 25 * n });
    }
    for (const b of this.batch.values()) b.flush();
    cityMap.setJam(jams);
  }
}
const WHITE = new THREE.Color('#ffffff');
