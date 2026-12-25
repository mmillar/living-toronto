import { readFileSync } from 'node:fs';
import { defineAdapter } from '../../../../server/src/core/adapter.ts';
import { subwayTrains, type SubwayLine } from './_subway.ts';

/** The TTC subway, simulated from its typical service (see _subway.ts): the TTC publishes no live subway positions. */
const LINES: SubwayLine[] = JSON.parse(readFileSync(new URL('./subway.json', import.meta.url), 'utf8')).lines;

export default defineAdapter({
  id: 'subway-ttc',
  intervalMs: 1000,   // every second, so a train's slowing into a station shows; it computes, so asks no one
  local: true,
  staleAfterMs: 60e3,
  async poll(ctx) { ctx.setEntities(subwayTrains(LINES, Date.now())); },
});
