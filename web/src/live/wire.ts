import * as THREE from 'three';
import type { Engine } from '../engine/engine.ts';
import type { TracksFile } from './rails.ts';

/** Overhead wire over tram track: a contact wire 5.5 m up and a pole every 35 m beside the rail, shown close up only. */
export const WIRE = { height: 5.5, span: 20, every: 35, offset: 2.6, pole: 7, near: 0.6 };

/** Wire segments (pairs of x, y, z) and pole feet (x, y, z) for every edge above ground. */
export function wireGeometry(net: TracksFile, ground: (x: number, z: number) => number): { wire: Float32Array; poles: Float32Array } {
  const wire: number[] = [], poles: number[] = [];
  for (const e of net.edges) {
    if (e[3]) continue;
    const c = e.slice(4); let along = 0, next = 0;
    for (let i = 0; i + 3 < c.length; i += 2) {
      const x0 = c[i], z0 = c[i + 1], x1 = c[i + 2], z1 = c[i + 3], L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-3) continue;
      const n = Math.max(1, Math.ceil(L / WIRE.span)), nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
      for (let j = 0; j < n; j++) {
        const xa = x0 + ((x1 - x0) * j) / n, za = z0 + ((z1 - z0) * j) / n, xb = x0 + ((x1 - x0) * (j + 1)) / n, zb = z0 + ((z1 - z0) * (j + 1)) / n;
        wire.push(xa, ground(xa, za) + WIRE.height, za, xb, ground(xb, zb) + WIRE.height, zb);
      }
      while (next < along + L) { const k = (next - along) / L, x = x0 + (x1 - x0) * k + nx * WIRE.offset, z = z0 + (z1 - z0) * k + nz * WIRE.offset; poles.push(x, ground(x, z), z); next += WIRE.every; }
      along += L;
    }
  }
  return { wire: Float32Array.from(wire), poles: Float32Array.from(poles) };
}

export class Wire {
  private group = new THREE.Group(); private built = false;
  constructor(private en: Engine, private net: TracksFile) { this.group.visible = false; en.scene.add(this.group); }
  update() {
    const near = this.en.mpp < WIRE.near;
    if (near && !this.built && this.en.city.heightData) this.build();
    this.group.visible = near && this.built;
  }
  private build() {
    this.built = true; const g = wireGeometry(this.net, (x, z) => Math.max(0, this.en.city.height(x, z)));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(g.wire, 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a2c2e })); lines.frustumCulled = false; this.group.add(lines);
    const pg = new THREE.BoxGeometry(0.22, WIRE.pole, 0.22); pg.translate(0, WIRE.pole / 2, 0);
    const n = g.poles.length / 3, poles = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: 0x3a3d40 }), n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) poles.setMatrixAt(i, m.makeTranslation(g.poles[i * 3], g.poles[i * 3 + 1], g.poles[i * 3 + 2]));
    poles.frustumCulled = false; this.group.add(poles);
  }
}
