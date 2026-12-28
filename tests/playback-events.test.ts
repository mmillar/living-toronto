import { describe, expect, it, vi } from 'vitest';
import type { CityEvent } from '../shared/model.ts';
import { eventsAt, PAST_KINDS } from '../shared/past.ts';
import { Live } from '../web/src/live/store.ts';
import { Clock } from '../web/src/ui/clock.ts';

const M = 60e3;
const ev = (id: string, kind: string, props: Record<string, unknown> = {}, extra: Partial<CityEvent> = {}): CityEvent => ({ id, kind, source: 'x', basis: 'observed', title: id, lat: 43.65, lon: -79.38, t: 0, severity: 1, props, ...extra }) as CityEvent;

describe('fires, police calls and outages at a past moment', () => {
  it('are the ones seen then, not before they were first seen or after they were last seen', () => {
    const rows = [{ e: ev('a', 'fire'), from: 10 * M, to: 40 * M }, { e: ev('b', 'fire'), from: 50 * M, to: 90 * M }];
    expect(eventsAt(rows, 20 * M).map((e) => e.id)).toEqual(['a']);
    expect(eventsAt(rows, 60 * M).map((e) => e.id)).toEqual(['b']);
    expect(eventsAt(rows, 5 * M)).toEqual([]);
    // events are saved once a minute: one last seen is still there up to a minute after
    expect(eventsAt(rows, 40.5 * M).map((e) => e.id)).toEqual(['a']);
    expect(eventsAt(rows, 42 * M)).toEqual([]);
  });
  it('a police call ends at its simulated end and has the cars it had then, all of them early on', () => {
    // a category 1 call (5 cars) at 0, lasting 60 min; saved last with 1 car left
    const call = { e: ev('p', 'police', { category: 1, cars: 1 }, { t: 0, start: 0, expires: 60 * M }), from: 1 * M, to: 59.5 * M };
    expect(eventsAt([call], 10 * M)[0].props.cars).toBe(5);
    expect(eventsAt([call], 45 * M)[0].props.cars).toBe(3);
    expect(eventsAt([call], 60.2 * M)).toEqual([]);
  });
  it('cover fires, police calls and power outages', () => {
    expect([...PAST_KINDS].sort()).toEqual(['fire', 'police', 'power-outage']);
  });
});

describe('the events the map shows', () => {
  const live = () => { const l = new Live(); for (const e of [ev('now-fire', 'fire'), ev('now-police', 'police'), ev('concert', 'concert')]) (l as any).feed.set(e.id, e); return l; };
  it('in playback, are the past fires and police calls with every other kind still live', () => {
    const l = live(), heard: boolean[] = []; l.onEvents.push((_a, snap) => heard.push(snap));
    l.setPast([ev('old-fire', 'fire')]);
    expect([...l.events.keys()].sort()).toEqual(['concert', 'old-fire']);
    expect(heard).toEqual([true]);
  });
  it('back live, are today’s again', () => {
    const l = live(); l.setPast([ev('old-fire', 'fire')]); l.setPast(null);
    expect([...l.events.keys()].sort()).toEqual(['concert', 'now-fire', 'now-police']);
  });
});

describe('the playback range', () => {
  const stub = { clear() {}, set() {}, prefill: async () => {}, invalidate() {}, tracks: new Map() } as any;
  it('keeps the last good range when the server refuses (too many requests), so the playback time stays a real time', async () => {
    const good = { from: 1000 * M, to: 2000 * M, frames: 10 };
    const f = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => good }).mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: 'slow down' }) });
    vi.stubGlobal('fetch', f);
    const c = new Clock(new Live(), stub, stub); await c.refreshRange(true);
    await c.refreshRange(true);
    expect(c.range).toMatchObject({ from: good.from, to: good.to });
    vi.unstubAllGlobals();
  });
  it('is asked for at most every 20 s unless forced, not on every redraw', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ from: 1, to: 2, frames: 1 }) }); vi.stubGlobal('fetch', f);
    const c = new Clock(new Live(), stub, stub); await c.refreshRange(); await c.refreshRange(); await c.refreshRange();
    expect(f).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
  it('a first seek does not play from time zero while it waits for the range', async () => {
    let answer: (v: unknown) => void = () => {}; const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn((u: string) => { asked.push(u); return u.includes('range') && asked.filter((a) => a.includes('range')).length > 1 ? new Promise((r) => (answer = r)) : Promise.resolve({ ok: true, json: async () => (u.includes('range') ? { from: 1000 * M, to: 2000 * M, frames: 9 } : []) }); }));
    const c = new Clock(new Live(), { ...stub, playback: 1 }, stub); await new Promise((r) => setTimeout(r, 0));   // the first range is in
    const s = c.seek(1500 * M); c.tick(0.016); c.tick(0.016);
    answer({ ok: true, json: async () => ({ from: 1000 * M, to: 2000 * M, frames: 9 }) }); await s;
    expect(asked.filter((u) => u.includes('block?b=0'))).toEqual([]);
    vi.unstubAllGlobals();
  });
});
