import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { Engine } from '../engine/engine.ts';
import { parkHeading, parkTrucks } from './fire-scene.ts';
import { layer } from './layers.ts';
import { Batch, MODELS } from './models.ts';
import type { Live } from './store.ts';

/**
 * The police cars at each call: as many as its category usually brings (5 for the most serious, 1 for the least), in
 * a short row with their lights flashing. The row is turned clear of buildings, and moved to the nearest clear spot when
 * the call's point (blurred, for the serious categories) falls inside one.
 */
export class PoliceCars {
  private group = new THREE.Group(); private batch: Batch; private dirty = true; private built = -1; private builtAt = 0;
  constructor(private en: Engine, private live: Live) {
    en.scene.add(this.group); this.batch = new Batch(MODELS.police.geo, false, this.group, (o) => this.en.casters.push(o), 32);
    live.onEvents.push(() => (this.dirty = true));
  }
  update() {
    const city = this.en.city, now = performance.now(), on = layer('police').on;
    if (city.built !== this.built && now - this.builtAt > 500) { this.built = city.built; this.builtAt = now; this.dirty = true; }
    if (!this.dirty && on === this.group.visible) return; this.dirty = false; this.group.visible = on;
    const m = new THREE.Matrix4(), rot = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(); let seed = 0;
    if (on) for (const ev of this.live.events.values()) {
      if (ev.kind !== 'police' || ev.lat == null || ev.lon == null) continue;
      let x = toX(ev.lon), z = toZ(ev.lat); const near = city.boxesNear(x, z, 120), blocked = (bx: number, bz: number) => near.some((b) => bx > b[0] - 1.5 && bx < b[2] + 1.5 && bz > b[1] - 1.5 && bz < b[3] + 1.5);
      // the nearest clear spot, searched outward a few metres at a time
      search: for (let r = 0; r <= 60 && blocked(x, z); r += 4) for (let a = 0; a < 16; a++) { const cx = x + r * Math.sin((a * Math.PI) / 8), cz = z + r * Math.cos((a * Math.PI) / 8); if (!blocked(cx, cz)) { x = cx; z = cz; break search; } }
      const lengths = Array(Number(ev.props.cars) || 1).fill(MODELS.police.len), heading = parkHeading(lengths, 0, (dx, dz) => blocked(x + dx, z + dz));
      for (const p of parkTrucks(lengths, heading)) {
        const px = x + p.x, pz = z + p.z; at.set(px, Math.max(0, city.height(px, pz)), pz); rot.setFromAxisAngle(up, (-p.heading * Math.PI) / 180); m.compose(at, rot, one);
        this.batch.add(m, WHITE, (seed++ * 0.37) % 1, 0);
      }
    }
    this.batch.flush();
  }
}
const WHITE = new THREE.Color('#f2f2ef');
