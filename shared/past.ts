import type { CityEvent } from './model.ts';

/** The kinds of event that playback shows as they were at the moment played, from the saved history: the rest stay live. */
export const PAST_KINDS = new Set(['fire', 'police', 'power-outage']);
/** A saved event and when it was first and last seen (ms). */
export interface SeenEvent { e: CityEvent; from: number; to: number }
/** Events are saved once a minute, so one last seen at t was still there up to a minute later. */
const SAVED_EVERY = 60e3;

/** The cars still at a police call this far (ms) into its length: all of them for the first half, then leaving one by one. */
export const carsAt = (cars: number, age: number, length: number) => (age <= length / 2 ? cars : Math.max(1, Math.ceil(cars * ((length - age) / (length / 2)))));

/** The saved events there at a moment, a police call with the cars it had then (5 for category 1 down to 1 for category 5). */
export function eventsAt(rows: SeenEvent[], t: number): CityEvent[] {
  const out: CityEvent[] = [];
  for (const { e, from, to } of rows) {
    const end = Math.min(to + SAVED_EVERY, e.kind === 'police' && e.expires ? e.expires : Infinity);
    if (t < from || t > end) continue;
    const cat = Number(e.props.category);
    out.push(e.kind === 'police' && cat >= 1 && cat <= 5 && e.expires ? { ...e, props: { ...e.props, cars: carsAt(6 - cat, t - e.t, e.expires - e.t) } } : e);
  }
  return out;
}
