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
