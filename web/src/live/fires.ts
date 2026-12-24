import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { CityEvent } from '../../../shared/model.ts';
import type { Engine } from '../engine/engine.ts';
import { ringBell } from './bell.ts';
import { fireIconSvg, FireWatch, parkHeading, parkTrucks, truckKind, type Truck } from './fire-scene.ts';
import type { World } from './world.ts';
import { layer } from './layers.ts';
import { Batch, MODELS } from './models.ts';
import type { Live } from './store.ts';

/**
 * Each fire's trucks, parked in the street with their lights flashing: one truck for each unit the fire service sent
 * (fireboats aside), at most 24, so a bigger alarm brings a bigger crowd. The street's direction comes with the fire;
 * when it does not, the trucks park side-on to the building the fire is drawn on. A new fire rings the bell, once for each alarm, and rings again when it goes up an alarm.
 */
const KINDS: Truck[] = ['pumper', 'aerial', 'rescue', 'command'];
export class FireTrucks {
  private group = new THREE.Group(); private batch = new Map<Truck, Batch>(); private watch = new FireWatch(); private dirty = true;
  /** false while the clock plays back the past: a fire from then does not ring now */
  isLive = () => true;
  /** the fires' icons: an orange flame with a bell for each alarm, drawn over the map where the world places each fire */
  el = Object.assign(document.createElement('div'), { className: 'fire-icons' }); private icons = new Map<string, { e: HTMLDivElement; alarm: number }>();
  constructor(private en: Engine, private live: Live, private world: World) {
    en.scene.add(this.group);
    for (const k of KINDS) this.batch.set(k, new Batch(MODELS[k].geo, false, this.group, (o) => this.en.casters.push(o), 16));
    live.onEvents.push(() => {
      this.dirty = true;
      const ring = this.watch.update([...live.events.values()].filter((e) => e.kind === 'fire').map((e) => ({ id: e.id, alarm: Number(e.props.alarm) || 0 })));
      // several at once ring as the highest of them
      if (ring.length && this.isLive() && layer('fires').on && layer('firebell').on && document.visibilityState === 'visible') ringBell(Math.max(...ring.map((r) => r.alarm)));
    });
    setInterval(() => (this.dirty = true), 30000);   // building tiles load later than the fire arrives
  }
  invalidate() { this.dirty = true; }

  private place(ev: CityEvent, m: THREE.Matrix4, seed: { n: number }) {
    if (ev.lat == null || ev.lon == null) return;
    const p = ev.props as { units?: string[]; heading?: number }, x = toX(ev.lon), z = toZ(ev.lat);
    let heading = p.heading;
    if (heading == null) { const r = this.en.city.roofNear(x, z, 45); heading = r ? (Math.atan2(r.x - x, -(r.z - z)) * 180) / Math.PI + 90 : 0; }
    const trucks = (p.units ?? []).map(truckKind).filter((k): k is Truck => !!k).slice(0, 24), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    const lengths = trucks.map((k) => MODELS[k].len);
    heading = parkHeading(lengths, heading, (dx, dz) => !!this.en.city.roofNear(x + dx, z + dz, 1.5));
    parkTrucks(lengths, heading).forEach((spot, i) => {
      const tx = x + spot.x, tz = z + spot.z; at.set(tx, Math.max(0, this.en.city.height(tx, tz)), tz);
      q.setFromAxisAngle(up, (-spot.heading * Math.PI) / 180); m.compose(at, q, s);
      this.batch.get(trucks[i])!.add(m, RED, (seed.n++ * 0.37) % 1, 0);
    });
  }

  /** Each fire's icon at the place the world gives its (unseen) marker this frame; clicks fall through to that marker. */
  private icons_() {
    const seen = new Set<string>();
    for (const m of this.world.shown) {
      if (m.ev?.kind !== 'fire') continue; const alarm = Number(m.ev.props.alarm) || 0; seen.add(m.id);
      let i = this.icons.get(m.id); if (!i) { i = { e: Object.assign(document.createElement('div'), { className: 'fire-icon' }), alarm: -1 }; this.icons.set(m.id, i); this.el.append(i.e); }
      if (i.alarm !== alarm) { i.alarm = alarm; i.e.innerHTML = fireIconSvg(alarm); i.e.title = `${m.ev.title}${alarm ? `, alarm ${alarm}` : ''}`; }
      const big = m.id === this.world.selected || m.id === this.world.hover;
      i.e.style.transform = `translate(${((m as any).sx as number).toFixed(1)}px,${((m as any).sy as number).toFixed(1)}px) translate(-50%,-58%) scale(${big ? 1.25 : 1})`; i.e.style.opacity = String(Math.min(1, m.a));
    }
    for (const [id, i] of this.icons) if (!seen.has(id)) { i.e.remove(); this.icons.delete(id); }
  }

  update() {
    this.icons_();
    const on = layer('fires').on; if (!this.dirty && on === this.group.visible) return; this.dirty = false; this.group.visible = on; const m = new THREE.Matrix4(), seed = { n: 0 };
    if (this.group.visible) for (const ev of this.live.events.values()) if (ev.kind === 'fire') this.place(ev, m, seed);
    for (const b of this.batch.values()) b.flush();
  }
}
const RED = new THREE.Color('#b5171e');
