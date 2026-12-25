import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { CityEvent } from '../../../shared/model.ts';
import type { Engine } from '../engine/engine.ts';
import { ringBell } from './bell.ts';
import { aroundBuilding, blockAround, buildingSearch, laneSpots, lineSpots, lotSpots, placeTrucks, type Spot, fireIconSvg, FireWatch, parkHeading, parkTrucks, sprays, streamOf, truckKind, type Truck } from './fire-scene.ts';
import { U } from '../engine/env.ts';
import type { World } from './world.ts';
import { layer } from './layers.ts';
import { Batch, MODELS } from './models.ts';
import type { Live } from './store.ts';

/**
 * Each fire's trucks with their lights flashing: one truck for each unit the fire service sent (fireboats aside), at
 * most 24, so a bigger alarm brings a bigger crowd. At a fire in a building each takes the free spot nearest it (the
 * lanes of the streets round the block, alleys and driveways, parking lots), and the pumpers and aerials pour water on it; at a fire outdoors (or before the building's tile loads) they line the street. A new fire rings the bell, once for each alarm, and rings again when it goes up an alarm.
 */
const KINDS: Truck[] = ['pumper', 'aerial', 'rescue', 'command'];
export class FireTrucks {
  private group = new THREE.Group(); private batch = new Map<Truck, Batch>(); private watch = new FireWatch(); private dirty = true;
  /** false while the clock plays back the past: a fire from then does not ring now */
  isLive = () => true;
  /** the fires' icons: an orange flame with a bell for each alarm, drawn over the map where the world places each fire */
  el = Object.assign(document.createElement('div'), { className: 'fire-icons' }); private icons = new Map<string, { e: HTMLDivElement; alarm: number }>();
  constructor(private en: Engine, private live: Live, private world: World) {
    en.scene.add(this.group); this.water.frustumCulled = false; this.water.renderOrder = 45; this.group.add(this.water);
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

  private layouts = new Map<string, { key: string; spots: { x: number; z: number; heading: number }[] }>();
  private place(ev: CityEvent, m: THREE.Matrix4, seed: { n: number }, water: number[][]) {
    if (ev.lat == null || ev.lon == null) return;
    const p = ev.props as { units?: string[]; heading?: number }, x = toX(ev.lon), z = toZ(ev.lat), city = this.en.city;
    const trucks = (p.units ?? []).map(truckKind).filter((k): k is Truck => !!k).slice(0, 24), lengths = trucks.map((k) => MODELS[k].len);
    // a fire in a building waits for its building to load, rather than standing its trucks somewhere else meanwhile
    if (buildingSearch(ev.title) && !city.buildingsReady(x, z)) return;
    const q = buildingSearch(ev.title), roof = q ? city.roofNear(x, z, q.r, q.tall) : null, near = city.boxesNear(x, z, 450), blocked = (bx: number, bz: number) => near.some((b) => bx > b[0] - 1.5 && bx < b[2] + 1.5 && bz > b[1] - 1.5 && bz < b[3] + 1.5);   // the buildings round the fire, listed once
    // the layout is worked out once and kept until the fire or the buildings round it change (tiles load later)
    const key = `${ev.t}|${(p.units ?? []).join()}|${roof?.box.join() ?? ''}|${near.length}`, kept = this.layouts.get(ev.id);
    let spots: { x: number; z: number; heading: number }[];
    if (kept?.key === key) spots = kept.spots;
    else {
      // the streets round the building (sent with the fire) make the block the trucks stand round; without them, a ring
      // round the building's bounds
      const xz = (l: number[]) => { const o: [number, number][] = []; for (let k = 0; k + 1 < l.length; k += 2) o.push([toX(l[k + 1]), toZ(l[k])]); return o; }, pr = ev.props as { roads?: number[][]; lots?: number[][]; lanes?: number[][] };
      const roads = (pr.roads ?? []).map(xz), block = roof && roads.length ? blockAround({ x: roof.x, z: roof.z }, roads) : null;
      // every place a truck could stand (the lanes of the streets round the block, alleys and driveways, parking lots),
      // each truck taking the free one nearest the building, those that pour water first
      const cand: Spot[] = roof ? [...(block && block.open.filter((o) => !o).length >= block.open.length / 4 ? laneSpots(block, blocked) : []), ...(pr.lanes ?? []).flatMap((l) => lineSpots(xz(l), blocked)), ...(pr.lots ?? []).flatMap((l) => lotSpots(xz(l), blocked))] : [];
      const got = roof && cand.length ? placeTrucks(trucks.map((k, i) => ({ len: lengths[i], first: sprays(k) })), cand, roof.box) : null;
      if (got) spots = got.map((p) => p ?? { x: NaN, z: NaN, heading: 0 });
      else if (roof) spots = aroundBuilding(roof.box, lengths, { x, z }, blocked);
      else {
        // outdoors, or the building's tile is not loaded yet: lined up along the street
        let heading = p.heading;
        if (heading == null) { const r = city.roofNear(x, z, 45); heading = r ? (Math.atan2(r.x - x, -(r.z - z)) * 180) / Math.PI + 90 : 0; }
        heading = parkHeading(lengths, heading, (dx, dz) => blocked(x + dx, z + dz));
        spots = parkTrucks(lengths, heading).map((o) => ({ x: x + o.x, z: z + o.z, heading: o.heading }));
      }
      this.layouts.set(ev.id, { key, spots });
    }
    const rot = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    spots.forEach((spot, i) => {
      if (Number.isNaN(spot.x)) return;   // no room left for this one
      at.set(spot.x, Math.max(0, city.height(spot.x, spot.z)), spot.z);
      rot.setFromAxisAngle(up, (-spot.heading * Math.PI) / 180); m.compose(at, rot, one);
      this.batch.get(trucks[i])!.add(m, RED, (seed.n++ * 0.37) % 1, 0);
      if (roof && sprays(trucks[i]) && Math.hypot(spot.x - roof.x, spot.z - roof.z) < 70 + Math.max(roof.box[2] - roof.box[0], roof.box[3] - roof.box[1]) / 2) { const w = streamOf(trucks[i], at, roof.box, roof.base, roof.top); water.push([w.from.x, w.from.y, w.from.z, w.via.x, w.via.y, w.via.z, w.to.x, w.to.y, w.to.z]); }
    });
  }

  /** The water: each stream a thin five-sided tube along its arc, widening from the nozzle to the building, with
   *  bands of light and shade running along it. The arc is bent on the graphics card from each stream's three points,
   *  so every stream is one instance of one small tube (160 triangles) and all of them are one draw call. */
  private water = (() => {
    const SEG = 16, SIDES = 5, T: number[] = [], A: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) for (let j = 0; j < SIDES; j++) { T.push(i / SEG); A.push((j / SIDES) * Math.PI * 2); }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES), c = a + SIDES, d = b + SIDES; idx.push(a, c, b, b, c, d); }
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(T.length * 3), 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
      vertexShader: `uniform float uTime; attribute float aT,aA; attribute vec3 iFrom,iVia,iTo; attribute float iSeed; varying float vT,vS,vA;
        void main(){ float t=aT; vec3 p=mix(mix(iFrom,iVia,t),mix(iVia,iTo,t),t); vec3 d=normalize(mix(iVia-iFrom,iTo-iVia,t)+1e-4);
          vec3 sd=normalize(cross(d,vec3(0.,1.,0.))+1e-4), up=cross(sd,d); float r=mix(.10,.6,t*t)*(1.+.12*sin(uTime*9.+t*20.+iSeed*7.));
          p+=(sd*cos(aA)+up*sin(aA))*r; vT=t; vS=iSeed; vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uTime,uNight; varying float vT,vS,vA;
        void main(){ float band=fract(vT*7.-uTime*2.4+vS); float b=smoothstep(0.,.25,band)*smoothstep(1.,.55,band);
          vec3 c=mix(vec3(.62,.78,.95),vec3(.97,.99,1.),b*.8+.2*sin(vA*2.)); c*=mix(1.,.5,uNight);
          gl_FragColor=vec4(c,(.45+.4*b)*(1.-smoothstep(.75,1.,vT)*.7)*smoothstep(0.,.06,vT)); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 45; return m;
  })();
  private setWater(streams: number[][]) {
    const g = this.water.geometry as THREE.InstancedBufferGeometry, n = streams.length, F = new Float32Array(n * 3), V = new Float32Array(n * 3), T = new Float32Array(n * 3), S = new Float32Array(n);
    streams.forEach((w, i) => { F.set(w.slice(0, 3), i * 3); V.set(w.slice(3, 6), i * 3); T.set(w.slice(6, 9), i * 3); S[i] = (i * 0.37) % 1; });
    g.setAttribute('iFrom', new THREE.InstancedBufferAttribute(F, 3)); g.setAttribute('iVia', new THREE.InstancedBufferAttribute(V, 3)); g.setAttribute('iTo', new THREE.InstancedBufferAttribute(T, 3)); g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(S, 1));
    g.instanceCount = n; this.water.visible = n > 0;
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

  /** the city's count of tiles built when the fires were last laid out */
  private built = -1; private builtAt = 0; private ready = '';
  update() {
    this.icons_();
    // tiles arriving (after a jump to a fire, say) can bring the building a fire is in: lay the fires out again, at most
    // a few times a second; each fire's layout is kept unless its own surroundings changed
    const city = this.en.city, now = performance.now();
    if (city.built !== this.built && now - this.builtAt > 250) { this.built = city.built; this.builtAt = now; const fires = [...this.live.events.values()].filter((e) => e.kind === 'fire' && e.lat != null && e.lon != null); if (fires.length) {
        this.dirty = true;
        // the icon moves onto its roof once the fire's building loads: the world's markers are rebuilt only then
        const ready = fires.map((e) => (city.buildingsReady(toX(e.lon!), toZ(e.lat!)) ? 1 : 0)).join(''); if (ready !== this.ready) { this.ready = ready; this.world.invalidate(); }
      } }
    const on = layer('fires').on; if (!this.dirty && on === this.group.visible) return; this.dirty = false; this.group.visible = on; const m = new THREE.Matrix4(), seed = { n: 0 };
    const water: number[][] = [];
    if (this.group.visible) for (const ev of this.live.events.values()) if (ev.kind === 'fire') this.place(ev, m, seed, water);
    for (const id of this.layouts.keys()) if (!this.live.events.has(id)) this.layouts.delete(id);
    for (const b of this.batch.values()) b.flush();
    this.setWater(water);
  }
}
const RED = new THREE.Color('#b5171e');
