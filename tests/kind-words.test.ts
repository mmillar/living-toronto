import { afterEach, describe, expect, it, vi } from 'vitest';

// layers.ts reads the city's words once, when it loads; each case loads it fresh with its own city text.
async function withText(text?: Record<string, unknown>) {
  vi.resetModules();
  vi.doMock('../shared/city.ts', async (orig) => { const m = await orig<typeof import('../shared/city.ts')>(); return { ...m, CITY: { ...m.CITY, text } }; });
  return import('../web/src/live/layers.ts');
}

describe('words for kinds of vehicle', () => {
  afterEach(() => { vi.doUnmock('../shared/city.ts'); vi.resetModules(); });
  it("uses the engine's words when a city says nothing", async () => {
    const l = await withText(undefined);
    expect([l.kindName('lightrail'), l.kindName('subway'), l.kindName('bus')]).toEqual(['Trolley', 'Subway', 'Bus']);
  });
  it("uses the city's own word for a kind, and keeps the rest", async () => {
    const l = await withText({ kinds: { lightrail: 'Streetcar' } });
    expect([l.kindName('lightrail'), l.kindName('subway')]).toEqual(['Streetcar', 'Subway']);
  });
});

describe('a note beside a layer', () => {
  afterEach(() => { vi.doUnmock('../shared/city.ts'); vi.resetModules(); });
  it("shows the city's note, such as where a layer's positions come from", async () => {
    const l = await withText({ layerNotes: { commuter: 'timetable' } });
    expect(l.LAYERS.find((x) => x.id === 'commuter')?.note).toBe('timetable');
  });
});
