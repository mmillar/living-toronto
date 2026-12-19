import { describe, expect, it } from 'vitest';
import { consistOf, trainOf } from '../web/src/live/consists.ts';
import { MODELS } from '../web/src/live/models.ts';

const C: [string, string, number][] = [['^UP$', 'updmu', 3], ['.', 'gotrain', 12]];
describe('which train runs a route', () => {
  it('picks the first pattern that matches the route', () => {
    expect(consistOf('UP', C)).toEqual({ model: 'updmu', cars: 3 });
    expect(consistOf('11260127-LW', C)).toEqual({ model: 'gotrain', cars: 12 });
    expect(consistOf('UP', undefined)).toBeUndefined();
  });
  it('makes up a GO train as a locomotive, coaches and a cab car, and UP Express with a cab at each end', () => {
    expect(trainOf('gotrain', 12)).toEqual([['mp40', false], ...Array(10).fill(['bilevel', false]), ['bilevelcab', true]]);
    expect(trainOf('updmu', 3)).toEqual([['updmucab', false], ['updmu', false], ['updmucab', true]]);
  });
  it('has models of the real lengths and heights', () => {
    const h = (k: string) => MODELS[k].geo.boundingBox!.max.y;
    expect([MODELS.mp40.len, MODELS.bilevel.len, MODELS.bilevelcab.len, MODELS.updmu.len]).toEqual([21.5, 25.9, 25.9, 26]);
    expect(h('bilevel')).toBeGreaterThan(4.6); expect(h('bilevel')).toBeLessThan(5.0);
    expect(h('updmu')).toBeLessThan(4.4);
  });
});

describe('a consist naming a model that does not exist', () => {
  it('is set aside rather than drawn', () => { expect(trainOf('nosuch', 3, (k) => k in MODELS)).toBeUndefined(); expect(trainOf('gotrain', 3, (k) => k in MODELS)?.length).toBe(3); });
});

import { check, CITY } from '../shared/city.ts';
describe('ships by kind', () => {
  it('has a Great Lakes bulk carrier: long, low, her bridge at the stern', () => {
    const b = MODELS.bulk.geo.boundingBox!;
    expect(MODELS.bulk.len).toBe(100); expect(b.max.z - b.min.z).toBeGreaterThan(95);
    const pos = MODELS.bulk.geo.getAttribute('position'); let tallest = { y: -1, z: 0 };
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > tallest.y) tallest = { y: pos.getY(i), z: pos.getZ(i) };
    expect(tallest.z).toBeGreaterThan(30); // the bridge is aft (+Z is the stern)
  });
  it('lets a city choose the model for a kind of ship', () => {
    expect(() => check({ ...CITY, ships: { cargo: 'bulk' } }, CITY.id)).not.toThrow();
    expect(() => check({ ...CITY, ships: { cargo: 3 } }, CITY.id)).toThrow(/ships/);
  });
});

import { consistSources } from '../web/src/live/consists.ts';
describe('TTC subway trains', () => {
  const ttc = CITY.id === 'toronto' ? CITY.transit!.find((f) => f.id === 'ttc')! : JSON.parse(require('node:fs').readFileSync(new URL('../cities/toronto/city.json', import.meta.url), 'utf8')).transit.find((f: any) => f.id === 'ttc');
  it('runs Toronto Rockets on Lines 1 (six cars) and 4 (four), and T1s on Line 2 (six)', () => {
    expect(consistOf('1', ttc.consists)).toEqual({ model: 'rocket', cars: 6 });
    expect(consistOf('2', ttc.consists)).toEqual({ model: 't1', cars: 6 });
    expect(consistOf('4', ttc.consists)).toEqual({ model: 'rocket', cars: 4 });
    expect(consistOf('504', ttc.consists)).toBeUndefined();   // a streetcar route: not a subway train
    expect(consistOf('5', ttc.consists)).toEqual({ model: 'freedom', cars: 2 });
    expect(consistOf('6', ttc.consists)).toEqual({ model: 'citadis', cars: 1 });
  });
  it('makes up each train with a cab car at each end, facing out', () => {
    expect(trainOf('rocket', 6)).toEqual([['rocketcab', false], ...Array(4).fill(['rocket', false]), ['rocketcab', true]]);
    expect(trainOf('t1', 4)).toEqual([['t1cab', false], ['t1', false], ['t1', false], ['t1cab', true]]);
  });
  it('has cars of the real lengths, red and silver, never in the line colour', () => {
    expect([MODELS.rocketcab.len, MODELS.rocket.len, MODELS.t1cab.len, MODELS.t1.len]).toEqual([23.2, 22.4, 23, 23]);
    for (const k of ['rocketcab', 'rocket', 't1cab', 't1']) {
      const c = MODELS[k].geo.getAttribute('col'); let red = 0, green = 0, tinted = 0;
      for (let i = 0; i < c.count; i++) { const r = c.getX(i), g = c.getY(i), b = c.getZ(i); if (r > 0.6 && g < 0.25 && b < 0.3) red++; if (g > r + 0.1 && g > b + 0.1) green++; if (c.getW(i) > 0) tinted++; }
      expect(red, `${k} red`).toBeGreaterThan(0); expect(green, `${k} green`).toBe(0); expect(tinted, `${k} tinted`).toBe(0);
    }
    expect(MODELS.rocketcab.geo.boundingBox!.max.y).toBeGreaterThan(3.5); expect(MODELS.rocketcab.geo.boundingBox!.max.y).toBeLessThan(3.9);
  });
  it('has the light rail vehicles of Lines 5 and 6, cabs at both ends, not in a line colour', () => {
    expect([MODELS.freedom.len, MODELS.citadis.len]).toEqual([20, 30]);
    expect(trainOf('freedom', 2)).toEqual([['freedom', false], ['freedom', false]]);
    for (const k of ['freedom', 'citadis']) {
      const c = MODELS[k].geo.getAttribute('col'); let tinted = 0; for (let i = 0; i < c.count; i++) if (c.getW(i) > 0) tinted++;
      expect(tinted, k).toBe(0);
      const bb = MODELS[k].geo.boundingBox!; expect(bb.max.z - bb.min.z).toBeCloseTo(MODELS[k].len, 0); expect(bb.max.y).toBeLessThan(3.9);
    }
  });
  it('applies a feed’s consists to its live, timetabled and simulated vehicles', () => {
    expect(consistSources('ttc')).toEqual(['transit-ttc', 'schedule-ttc', 'subway-ttc']);
  });
});
