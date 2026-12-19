import { describe, expect, it } from 'vitest';
import { AIRCRAFT, aircraftClass } from '../web/src/live/aircraft.ts';
import { MODELS } from '../web/src/live/models.ts';

describe('aircraft, sorted into classes by type', () => {
  it('has at least ten classes, each with a model of its own', () => {
    expect(Object.keys(AIRCRAFT).length).toBeGreaterThanOrEqual(10);
    for (const k of Object.keys(AIRCRAFT)) expect(MODELS[k], k).toBeTruthy();
  });

  it('tells the big ones apart', () => {
    expect(aircraftClass('A388')).toBe('a380');
    for (const t of ['B744', 'B748', 'B74F', 'B74S']) expect(aircraftClass(t), t).toBe('b747');
    for (const t of ['A346', 'A343', 'IL96']) expect(aircraftClass(t), t).toBe('quadjet');
    for (const t of ['B77W', 'B772', 'B77L', 'B779']) expect(aircraftClass(t), t).toBe('heavytwin');
    for (const t of ['B788', 'B789', 'B78X', 'A359', 'A35K', 'A333', 'A339', 'B763']) expect(aircraftClass(t), t).toBe('twinwide');
    for (const t of ['MD11', 'DC10', 'L101']) expect(aircraftClass(t), t).toBe('trijet');
  });

  it('tells the single-aisle jets apart', () => {
    for (const t of ['B752', 'A321', 'A21N', 'B39M', 'B3XM']) expect(aircraftClass(t), t).toBe('narrowlong');
    for (const t of ['A320', 'A20N', 'A319', 'B738', 'B38M', 'B737', 'BCS3']) expect(aircraftClass(t), t).toBe('narrow');
    for (const t of ['E170', 'E75L', 'E75S', 'E190', 'E295', 'BCS1']) expect(aircraftClass(t), t).toBe('regionaljet');
    for (const t of ['CRJ9', 'CRJ2', 'E145', 'MD82', 'F100']) expect(aircraftClass(t), t).toBe('rearjet');
  });

  it('tells propellers, business jets, light aircraft and helicopters apart', () => {
    for (const t of ['DH8D', 'DH8C', 'AT76', 'AT45']) expect(aircraftClass(t), t).toBe('turboprop');
    for (const t of ['BE20', 'B190', 'PC12', 'C208', 'DHC6']) expect(aircraftClass(t), t).toBe('smallprop');
    for (const t of ['GLF6', 'GLEX', 'CL35', 'C56X', 'E550', 'C25A', 'LJ45']) expect(aircraftClass(t), t).toBe('bizjet');
    for (const t of ['C172', 'P28A', 'PA46', 'TB20', 'SR22']) expect(aircraftClass(t), t).toBe('ga');
    for (const t of ['B06', 'EC35', 'S76']) expect(aircraftClass(t), t).toBe('heli');
  });

  it('falls back on the size class the transponder sends', () => {
    expect(aircraftClass('', 'A1')).toBe('ga'); expect(aircraftClass('', 'A2')).toBe('bizjet'); expect(aircraftClass('', 'A3')).toBe('narrow');
    expect(aircraftClass('', 'A4')).toBe('narrowlong'); expect(aircraftClass('', 'A5')).toBe('twinwide'); expect(aircraftClass('', 'A7')).toBe('heli');
    expect(aircraftClass('ZZZZ')).toBe('narrow');
  });

  it('builds each model at its class’s length and span, the A380 the tallest and the 747 the longest', () => {
    for (const [k, a] of Object.entries(AIRCRAFT)) {
      const bb = MODELS[k].geo.boundingBox!, L = bb.max.z - bb.min.z, W = bb.max.x - bb.min.x;
      expect(L / a.L, `${k} length`).toBeGreaterThan(0.9); expect(L / a.L, `${k} length`).toBeLessThan(1.12);
      expect(W / a.span, `${k} span`).toBeGreaterThan(0.9); expect(W / a.span, `${k} span`).toBeLessThan(1.1);
      expect(MODELS[k].len).toBe(a.L);
    }
    const h = (k: string) => MODELS[k].geo.boundingBox!.max.y;
    expect(h('a380')).toBeGreaterThan(h('b747')); expect(h('b747')).toBeGreaterThan(h('twinwide')); expect(h('twinwide')).toBeGreaterThan(h('narrow'));
    expect(AIRCRAFT.b747.L).toBeGreaterThan(AIRCRAFT.a380.L - 3);
    expect(AIRCRAFT.a380.engines).toBe(4); expect(AIRCRAFT.trijet.engines).toBe(3); expect(AIRCRAFT.turboprop.props).toBe(true);
  });
});
