import { describe, expect, it } from 'vitest';
import { attribution } from '../web/src/ui/attribution.ts';
import { readFileSync } from 'node:fs';
import { check, ENGINE } from '../shared/city.ts';

const OSM: [string, string] = ['© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'];

describe('the credit line on the map', () => {
  it("is the city's own credits, then what it is built on and part of", () => {
    expect(attribution({ text: { attribution: [OSM, 'City of Toronto'] }, repo: 'https://github.com/me/living-toronto' } as any)).toEqual([
      OSM, 'City of Toronto', ['Built on Living Boston', ENGINE.repo], ['Part of Living World', ENGINE.world[1]],
    ]);
  });
  it('is not there for a city that does not ask for it', () => {
    expect(attribution({ text: {} } as any)).toEqual([]);
  });
  it('leaves out the engine when the city says "credit": false, and Living Boston on its own repo', () => {
    expect(attribution({ text: { attribution: [OSM] }, credit: false } as any)).toEqual([OSM]);
    expect(attribution({ text: { attribution: [OSM] }, repo: ENGINE.repo } as any)).toEqual([OSM, ['Part of Living World', ENGINE.world[1]]]);
  });
  it('is checked in city.json: strings and [text, https address] pairs', () => {
    expect(() => check({ ...minimal(), text: { attribution: [['OSM', 'javascript:alert(1)']] } }, 'toronto')).toThrow(/attribution/);
    expect(() => check({ ...minimal(), text: { attribution: [OSM, 'TTC'] } }, 'toronto')).not.toThrow();
  });
});

function minimal() {
  return JSON.parse(readFileSync(new URL('../cities/toronto/city.json', import.meta.url), 'utf8'));
}
