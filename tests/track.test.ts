import { describe, expect, it } from 'vitest';
import { Watch, type Asset } from '../web/src/ui/track.ts';

const plane: Asset = { id: 'aircraft:c01e11', kind: 'aircraft', label: 'Flair Airlines 651', layer: 'Aircraft' };
const car: Asset = { id: 'transit-ttc:4582', kind: 'streetcar', label: '501 Queen', layer: 'Streetcars & LRT' };
const setup = () => { let t = 0; const sent: Record<string, unknown>[] = []; const w = new Watch((e) => sent.push(e), () => t); return { w, sent, at: (s: number) => { t = s * 1000; } }; };

describe('what the app tells Tag Manager about the things a visitor watches', () => {
  it('sends a random follow from a layer count, then how long the asset was watched when the visitor moves on', () => {
    const { w, sent, at } = setup();
    w.start(plane, 'random'); at(42.4); w.start(null, 'map');
    expect(sent.map((e) => e.event)).toEqual(['follow_random', 'asset_select', 'asset_watch']);
    expect(sent[1]).toMatchObject({ asset_id: plane.id, asset_kind: 'aircraft', asset_label: 'Flair Airlines 651', asset_layer: 'Aircraft', how: 'random' });
    expect(sent[2]).toMatchObject({ asset_id: plane.id, how: 'random', seconds: 42, ride: false });
  });
  it('marks a watch that included a ride-along, and sends the ride itself', () => {
    const { w, sent, at } = setup();
    w.start(car, 'map'); at(5); w.ride(); at(65); w.start(plane, 'map');
    expect(sent.map((e) => e.event)).toEqual(['asset_select', 'ride_along', 'asset_watch', 'asset_select']);
    expect(sent[2]).toMatchObject({ asset_id: car.id, seconds: 65, ride: true });
  });
  it('does not count time while the page is hidden, and does not send a watch under a second', () => {
    const { w, sent, at } = setup();
    w.start(car, 'search'); at(10); w.pause(); at(500); w.resume(); at(530); w.start(null, 'map');
    expect(sent.filter((e) => e.event === 'asset_watch').map((e) => e.seconds)).toEqual([10, 30]);
    sent.length = 0; w.start(car, 'map'); at(530.5); w.start(null, 'map');
    expect(sent.map((e) => e.event)).toEqual(['asset_select']);
  });
  it('sends every key on every event, so a value from one event never carries into the next', () => {
    const { w, sent, at } = setup();
    w.start(car, 'map'); at(20); w.start(plane, 'map');
    const keys = Object.keys(sent[0]).sort(); for (const e of sent) expect(Object.keys(e).sort()).toEqual(keys);
    expect(sent[2].seconds).toBeUndefined();
  });
  it('starts nothing for the same asset selected again', () => {
    const { w, sent } = setup();
    w.start(car, 'map'); w.start(car, 'map');
    expect(sent.map((e) => e.event)).toEqual(['asset_select']);
  });
});
