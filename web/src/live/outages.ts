import * as THREE from 'three';
import { toX, toZ } from '../../../shared/geo.ts';
import type { Engine } from '../engine/engine.ts';
import { U } from '../engine/env.ts';
import { layer } from './layers.ts';
import { bandColour, pickBuildings, rasterize, shadeCells } from './outage-scene.ts';
import { CITY } from '../../../shared/city.ts';
import type { Live } from './store.ts';

/**
 * Power outages drawn in the city: a dark orange lightning bolt floating, turning, over as many buildings inside each
 * outage's area as it has customers out (outage-scene.ts picks them), and, when the "Outage areas shaded" layer is on,
 * the area tinted in the utility's colour for its size. The outline itself is drawn with the other events' lines.
 */
const MAX_BOLTS = 2000, MASK = 2048;

/** A lightning bolt about 7 m tall and 0.8 m thick, centred on its middle. */
function boltGeometry() {
  const s = new THREE.Shape([[0.9, 3.6], [-1.5, -0.2], [-0.1, -0.2], [-0.9, -3.6], [1.6, 0.6], [0.2, 0.6], [1.4, 3.6]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false }); g.translate(0, 0, -0.4); return g;
}

export class Outages {
  group = new THREE.Group(); private dirty = true; private built = -1; private builtAt = 0; private shown = '';
  private bolts: THREE.InstancedMesh; private seeds: THREE.InstancedBufferAttribute; private shade = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec3 color; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // a light tint by day; at night dimmer still, so it reads as a tint and the dark houses show the outage
    fragmentShader: 'uniform float uNight; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*mix(1.,.45,uNight),mix(.2,.12,uNight)); }',
  }));
  /** where the power is out, for the lights at night (U.uOut) */
  private mask = new THREE.DataTexture(new Uint8Array(MASK * MASK), MASK, MASK, THREE.RedFormat, THREE.UnsignedByteType); private maskKey = '';
  constructor(private en: Engine, private live: Live) {
    const g = boltGeometry(); this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BOLTS), 1); g.setAttribute('iSeed', this.seeds);
    this.bolts = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U },
      vertexShader: `uniform float uTime; attribute float iSeed; varying vec3 vN;
        void main(){ float a=uTime*.9+iSeed*6.283, c=cos(a), s=sin(a); mat3 R=mat3(c,0.,-s, 0.,1.,0., s,0.,c);
          vec3 p=R*position; vec4 o=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); float k=clamp(length(o.xyz-cameraPosition)/1000.,1.,4.);   // larger far away, so a neighbourhood's bolts still read
          p=p*k; p.y+=3.6*(k-1.)+sin(uTime*1.6+iSeed*9.)*.6*k; vN=normalize(mat3(instanceMatrix)*(R*normal));
          gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 uSunDir; uniform float uLamps; varying vec3 vN;
        void main(){ vec3 base=vec3(.78,.33,.05); float l=.55+.45*max(dot(normalize(vN),normalize(uSunDir)),0.);
          gl_FragColor=vec4(base*l*(1.-.35*uLamps)+vec3(1.,.42,.06)*uLamps*.55,1.); }`,
    }), MAX_BOLTS);
    this.bolts.frustumCulled = false; this.bolts.count = 0; this.shade.frustumCulled = false; this.shade.renderOrder = 41;
    this.group.add(this.bolts, this.shade); en.scene.add(this.group);
    live.onEvents.push(() => (this.dirty = true));
    this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter; U.uOut.value = this.mask;
  }

  update() {
    // building tiles arriving can bring an outage's buildings: lay it out again, a few times a second at most
    const city = this.en.city, now = performance.now(), on = layer('outages').on, shade = on && layer('outageshade').on, key = `${on}${shade}`;
    if (city.built !== this.built && now - this.builtAt > 500) { this.built = city.built; this.builtAt = now; this.dirty = true; }
    if (!this.dirty && key === this.shown) return; this.dirty = false; this.shown = key;
    const m = new THREE.Matrix4(), P: number[] = [], C: number[] = [], col = new THREE.Color(); let n = 0;
    const rings: [number, number][][] = [];
    if (on) for (const ev of this.live.events.values()) {
      const ring = (ev.props as { polygon?: [number, number][] }).polygon; if (ev.kind !== 'power-outage' || !ring?.length) continue;
      const xz = ring.map(([lat, lon]) => [toX(lon), toZ(lat)] as [number, number]); rings.push(xz); const xs = xz.map((p) => p[0]), zs = xz.map((p) => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, r = Math.hypot(Math.max(...xs) - cx, Math.max(...zs) - cz);
      for (const b of pickBuildings(city.boxesNear(cx, cz, r), xz, Number(ev.props.customers) || 0, ev.id)) {
        if (n >= MAX_BOLTS) break;
        m.makeTranslation((b[0] + b[2]) / 2, b[4] + 7, (b[1] + b[3]) / 2); this.bolts.setMatrixAt(n, m); this.seeds.setX(n, (n * 0.618) % 1); n++;
      }
      if (shade) {
        col.set(bandColour(Number(ev.props.customers) || 0)); const h = 10;
        for (const [x, z] of shadeCells(xz, 20)) {
          const y = (a: number, b: number) => Math.max(0, city.height(a, b)) + 0.6, q = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]].map(([a, b]) => [a, y(a, b), b]);
          for (const k of [0, 2, 1, 0, 3, 2]) { P.push(...q[k]); C.push(col.r, col.g, col.b); }
        }
      }
    }
    // the map of where the power is out, over the city's bounds (about 50 m a pixel), redrawn only when the areas change
    const mk = JSON.stringify(rings.map((r) => r.map((p) => p.map(Math.round))));
    if (mk !== this.maskKey) {
      this.maskKey = mk; const B = CITY.bounds, box = { x0: toX(B.west), x1: toX(B.east), z0: toZ(B.north), z1: toZ(B.south) };
      (this.mask.image.data as Uint8Array).set(rasterize(rings, box, MASK, MASK)); this.mask.needsUpdate = true;
      U.uOutBox.value.set(box.x0, box.z0, rings.length ? 1 / (box.x1 - box.x0) : 0, 1 / (box.z1 - box.z0));
    }
    this.bolts.count = n; this.bolts.instanceMatrix.needsUpdate = true; this.seeds.needsUpdate = true;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    this.shade.geometry.dispose(); this.shade.geometry = g; this.shade.visible = P.length > 0;
  }
}
