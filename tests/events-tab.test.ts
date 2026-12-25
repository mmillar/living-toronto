import { describe, expect, it } from 'vitest';
import { EVENT_SECTIONS, LAYERS } from '../web/src/live/layers.ts';
import type { CityEvent } from '../shared/model.ts';

const ev = (id: string, kind: CityEvent['kind'], props: Record<string, unknown>, t = 0): CityEvent => ({ id, kind, source: 's', title: id, lat: 43.7, lon: -79.4, t, severity: 1, basis: 'observed', props });

describe('the Events tab', () => {
  it('holds the fires, police calls and power outages, which leave the Layers drawer', () => {
    expect(EVENT_SECTIONS.map((s) => s.title)).toEqual(['Fires', 'Police calls', 'Power outages']);
    expect(EVENT_SECTIONS.flatMap((s) => s.layers)).toEqual(['fires', 'police', 'outages', 'outageshade']);
    for (const id of ['fires', 'police', 'outages', 'outageshade']) expect(LAYERS.find((l) => l.id === id)?.tab).toBe('events');
    expect(LAYERS.filter((l) => l.tab === 'events')).toHaveLength(4); expect(LAYERS.some((l) => l.id === 'firebell')).toBe(false);   // the bell is gone
  });
  it('lists the biggest first in each section: alarms, then category, then customers out', () => {
    const [f, p, o] = EVENT_SECTIONS, all = [ev('f1', 'fire', { alarm: 0 }, 5), ev('f2', 'fire', { alarm: 2 }, 1), ev('p1', 'police', { category: 4 }), ev('p2', 'police', { category: 1 }), ev('o1', 'power-outage', { customers: 30 }), ev('o2', 'power-outage', { customers: 900 }), ev('w', 'water-main', {})];
    expect(f.list(all).map((e) => e.id)).toEqual(['f2', 'f1']);
    expect(p.list(all).map((e) => e.id)).toEqual(['p2', 'p1']);
    expect(o.list(all).map((e) => e.id)).toEqual(['o2', 'o1']);
  });
});
