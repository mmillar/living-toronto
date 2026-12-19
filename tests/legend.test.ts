import { describe, expect, it } from 'vitest';
import { legendRows } from '../web/src/ui/legend.ts';
import { airSpeed, altitude, boatSpeed, speed } from '../shared/units.ts';

const T = 1_800_000_000_000;
const e = (o: any) => ({ id: 'x', source: 's', basis: 'observed', label: '', lat: 43.65, lon: -79.38, t: T - 12_000, props: {}, ...o });

describe('the floating legend', () => {
  it('tells a streetcar by its route, car, destination, next stop and motion', () => {
    const r = legendRows(e({ kind: 'lightrail', label: 'King', heading: 270, speed: 0, props: { route: '504', routeName: 'King', vehicle: '4508', to: 'Dundas West Station', next: 'King St W at Spadina Ave', status: 'stopped', occupancy: 'few seats available' } }), { now: T, kind: 'Streetcar', model: 'flexA', delayS: 90 });
    expect(r.title).toBe('504 King · Streetcar 4508');
    expect(r.rows).toEqual(['→ Dundas West Station', 'Next stop  King St W at Spadina Ave', `Stopped · ${speed(0)} · heading west`, 'Few seats available · Drawn as a Flexity Outlook', 'Seen 12 s ago · shown 90 s behind']);
    expect(r.foot).toBeUndefined();
  });
  it('tells an airliner by flight, type, route, height and speed', () => {
    const r = legendRows(e({ kind: 'aircraft', label: 'Air Canada 123', alt: 900, speed: 80, heading: 60, props: { callsign: 'ACA123', typeName: 'Airbus A220-300', from: 'YUL', to: 'YYZ', vr: -4, phase: 'Landing runway 06L' } }), { now: T });
    expect(r.title).toBe('Air Canada 123');
    expect(r.rows).toEqual(['Airbus A220-300', 'YUL → YYZ', `${altitude(900)}, descending`, `${airSpeed(80)} · heading north-east`, 'Landing runway 06L', 'Seen 12 s ago']);
  });
  it('says an aircraft is shown ten seconds behind, and when it is carrying on without new reports', () => {
    const a = e({ kind: 'aircraft', label: 'Air Canada 123', alt: 900, speed: 80, heading: 60, props: {} });
    expect(legendRows(a, { now: T, delayS: 10 }).rows.at(-1)).toBe('Seen 12 s ago · shown 10 s behind');
    expect(legendRows(a, { now: T, delayS: 10, coastS: 25 }).rows.at(-1)).toBe('No report for 25 s: carrying on along its course');
  });
  it('says what an aircraft of unknown type is drawn as', () => {
    const r = legendRows(e({ kind: 'aircraft', label: 'N123AB', alt: 900, props: { category: 'A3' } }), { now: T, model: 'narrow' });
    expect(r.rows).toContain('Drawn as a Boeing 737');
    expect(legendRows(e({ kind: 'aircraft', label: 'AC 1', props: { typeName: 'Boeing 737 MAX 8' } }), { now: T, model: 'narrow' }).rows.some((x) => x.startsWith('Drawn'))).toBe(false);
  });
  it('says only what it knows of a private aircraft', () => {
    const r = legendRows(e({ kind: 'aircraft', label: 'Cessna 172', alt: undefined, speed: undefined, props: {} }), { now: T });
    expect(r.title).toBe('Cessna 172'); expect(r.rows).toEqual(['Seen 12 s ago']);
  });
  it('tells a ship by its kind, destination, speed and length', () => {
    const r = legendRows(e({ kind: 'vessel', label: 'Ongiara', speed: 3, heading: 180, props: { class: 'ferry', dest: 'Toronto Island', length: 33 } }), { now: T });
    expect(r.rows).toEqual(['Ferry', '→ Toronto Island', `${boatSpeed(3)} · heading south`, 'Length 33 m', 'Seen 12 s ago']);
  });
  it('footnotes a train placed from the timetable', () => {
    const r = legendRows(e({ kind: 'commuter', basis: 'scheduled', label: 'Lakeshore West', props: { route: 'LW', routeName: 'Lakeshore West', to: 'Aldershot GO', next: 'Exhibition GO' } }), { now: T, kind: 'Train', model: 'mp40', note: 'From the timetable: live GO data is not connected yet.' });
    expect(r.title).toBe('LW Lakeshore West · Train');
    expect(r.rows).toContain('→ Aldershot GO'); expect(r.rows).toContain('Drawn as an MP40 and BiLevel coaches');
    expect(r.rows.some((x) => x.startsWith('Seen'))).toBe(false);
    expect(r.foot).toBe('From the timetable: live GO data is not connected yet.');
  });
  it('footnotes a simulated subway train with the note it carries, and says nothing of when it was seen', () => {
    const r = legendRows(e({ kind: 'subway', basis: 'simulated', label: 'Line 1 Yonge-University', props: { route: '1', routeName: 'Line 1 Yonge-University', to: 'Finch Station', next: 'Union Station', note: 'Simulated: no live subway positions.' } }), { now: T, kind: 'Subway' });
    expect(r.rows).toContain('→ Finch Station');
    expect(r.rows.some((x) => x.startsWith('Seen'))).toBe(false);
    expect(r.foot).toBe('Simulated: no live subway positions.');
  });
});

describe('the model in the legend', () => {
  it('says what the train is drawn as, not what it is', () => {
    const r = legendRows(e({ kind: 'commuter', label: 'Lakeshore West', props: { route: 'LW', routeName: 'Lakeshore West' } }), { now: T, kind: 'Train', model: 'mp40' });
    expect(r.rows).toContain('Drawn as an MP40 and BiLevel coaches');
  });
});

import { followDist } from '../web/src/ui/legend.ts';
describe('how far the camera keeps from what it follows', () => {
  it('comes close enough to see an aircraft or a ship', () => {
    expect(followDist('aircraft', 1800)).toBe(650); expect(followDist('helicopter', 1800)).toBe(400); expect(followDist('vessel', 3000)).toBe(500);
  });
  it('leaves a train or bus where you had it, unless far out', () => { expect(followDist('bus', 900)).toBe(900); expect(followDist('lightrail', 8000)).toBe(1900); });
});
