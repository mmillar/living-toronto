import type { Entity, Observation } from '../../../shared/model.ts';
import { eventsAt, type SeenEvent } from '../../../shared/past.ts';
import type { Live } from '../live/store.ts';
import type { Fleet } from '../live/fleet.ts';
import type { World } from '../live/world.ts';
import { hourIn } from './dom.ts';

type Frame = { t: number; rows: [string, string, number, number, number, number, number, string, string][] };
/** One notion of "now": live, a lighting preview, or playback of recorded frames. */
export class Clock {
  onChange: (() => void)[] = []; isLive = true; paused = false; speed = 10; private pt = 0; private frames: Frame[] = []; private loading = false; private loadedTo = 0; private idx = 0; range = { from: 0, to: 0, frames: 0 }; lightOffset: number | null = null; preview: null | 'spring' | 'summer' | 'autumn' | 'snow' | 'rain' | 'fog' = null; pastEnv = new Map<string, any>(); pastObs: Observation[] = []; private ctxT = 0; private fired = 0; private rangeAt = 0; private pastEv: SeenEvent[] = []; private shownKey = ''; private ctxN = 0;
  constructor(private live: Live, private fleet: Fleet, private world: World) { void this.refreshRange(); }
  fire() { this.onChange.forEach((f) => f()); }
  now() { return this.isLive ? this.live.now() : this.pt; }
  env<T = any>(k: string): T | undefined { return this.isLive ? this.live.get(k) : (this.pastEnv.get(k) ?? undefined); }
  weather(): any { return this.env('weather'); }
  lightTime() { const n = this.now(); return this.lightOffset == null ? n : n + (this.lightOffset - hourIn(n)) * 3600e3; }
  lightHour() { return this.lightOffset ?? hourIn(this.now()); }
  setLight(h: number | null) { this.lightOffset = h; this.fire(); }
  /** How much is recorded: asked for at most every 20 s unless forced, and a refusal (e.g., too many requests) keeps the last. */
  async refreshRange(force = false) {
    const n = Date.now(); if (!force && n - this.rangeAt < 20e3) return; this.rangeAt = n;
    try { const r = await fetch('/api/history/range'); if (!r.ok) return; const d = await r.json(); if (Number.isFinite(d.from) && Number.isFinite(d.to)) this.range = { from: d.from, to: d.to, frames: d.frames ?? 0 }; } catch { /* keep the last */ }
  }
  async seek(t: number) { if (this.isLive) { await this.refreshRange(true); /* live until the range is in: a tick before would play from time zero */ this.isLive = false; this.world.playback = true; } if (!Number.isFinite(t)) return; this.pt = Math.min(Math.max(t, this.range.from), this.range.to - 30e3); this.pastEv = []; this.shownKey = ''; this.ctxN++; this.live.setPast([]); this.frames = []; this.idx = 0; this.loadedTo = this.pt - 40e3; this.ctxT = 0; this.fleet.clear(); this.fleet.playback = this.speed; await this.more(); if (this.loadedTo < this.pt + 60e3) await this.more(); this.fire(); }
  goLive() { this.isLive = true; this.paused = false; this.world.playback = false; this.fleet.playback = 1; this.frames = []; this.pastEv = []; this.live.setPast(null); this.fleet.clear(); for (const e of this.live.entities.values()) this.fleet.set(e); void this.fleet.prefill(); this.world.invalidate(); this.fire(); }
  private async more() { if (this.loading || this.loadedTo >= this.range.to) return; this.loading = true; const b = Math.floor(this.loadedTo / 300e3), end = (b + 1) * 300e3; try { const r = await fetch(`/api/history/block?b=${b}`); if (!r.ok) throw new Error(String(r.status)); const f: Frame[] = await r.json(); if (!this.isLive) { const last = this.frames.at(-1)?.t ?? this.pt - 40e3; this.frames.push(...f.filter((x) => x.t > last)); this.loadedTo = end; } } catch { await new Promise((r) => setTimeout(r, 1500)); } this.loading = false; }
  tick(dt: number) {
    if (this.isLive) return; if (!this.paused) this.pt += dt * 1000 * this.speed; this.fleet.playback = this.speed; if (this.pt > this.range.to - 20e3) { this.goLive(); return; } if (this.loadedTo - this.pt < Math.max(120e3, this.speed * 20e3)) void this.more();
    while (this.idx < this.frames.length && this.frames[this.idx].t <= this.pt + 1000 * this.speed * 0.2) { const f = this.frames[this.idx], nx = this.frames[this.idx + 1], g = nx ? nx : f, dur = Math.max(120, (nx ? nx.t - f.t : 15000) / this.speed); const seen = new Set<string>(); for (const [id, kind, lat, lon, alt, hd, sp, label, color] of g.rows) { seen.add(id); const liveE = this.live.entities.get(id); this.fleet.set({ id, kind: kind as any, source: id.split(':')[0], label, lat, lon, alt, heading: hd < 0 ? undefined : hd, speed: sp, t: g.t, basis: 'historical', props: { ...(liveE?.props ?? {}), color, route: kind === 'bus' ? /Route (\S+)/.exec(label)?.[1] : (liveE?.props.route ?? this.routeOf(kind, label)), onGround: alt <= 8 && (kind === 'aircraft') && sp < 60 ? true : undefined, vr: 0 } } as Entity, dur); } for (const id of [...this.fleet.tracks.keys()]) if (!seen.has(id)) this.fleet.drop(id); this.idx++; }
    if (this.idx > 200) { this.frames.splice(0, this.idx - 2); this.idx = 2; } if (Math.abs(this.pt - this.ctxT) > 5 * 60e3) { this.ctxT = this.pt; void this.context(this.pt); } const n = performance.now(); if (n - this.fired > 250) { this.fired = n; this.showEvents(); this.fire(); }
  }
  private routeOf(kind: string, label: string) { return kind === 'lightrail' ? (/^[BCDE]$/.test(label) ? 'Green-' + label : 'Mattapan') : label.replace(/ Line$/, ''); }
  /** The fires, police calls and outages there at the playback time, put on the map when they change. */
  private showEvents() { const evs = eventsAt(this.pastEv, this.pt), k = evs.map((e) => `${e.id}:${e.props.cars ?? ''}`).join(); if (k !== this.shownKey) { this.shownKey = k; this.live.setPast(evs); } }
  private async context(t: number) { const n = ++this.ctxN; try { const d = await (await fetch('/api/history/context?t=' + Math.round(t))).json(); if (n !== this.ctxN || this.isLive) return; this.pastEnv = new Map(d.env.map((e: any) => [e.key, e.value])); this.pastObs = d.obs; this.pastEv = d.events ?? []; this.shownKey = ''; this.showEvents(); this.world.invalidate(); } catch { /* optional */ } }
}
