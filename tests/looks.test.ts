import { describe, expect, it } from 'vitest';
import { LOOKS, packLooks, setLooks, type Look } from '../web/src/engine/looks.ts';

const look = (o: Partial<Look> = {}): Look => ({ id: 32, wall: [1, 1, 1], roof: [1, 1, 1], spandrel: [1, 1, 1], grid: [1, 1, 1, 1], finish: 'matte', ...o });

describe('the city palette of looks, as the building shader reads it', () => {
  it('packs a look into its row: wall and finish, roof, spandrel, grid', () => {
    const a = packLooks([look({ id: 33, wall: [1, 0.5, 0], roof: [0.7, 0.35, 0], spandrel: [0.2, 0.2, 0.2], grid: [4, 2, 0.5, 0.7], finish: 'gold' })]);
    const r = 1 * 16; // row 1 (id 33), 4 texels of 4 floats
    expect([...a.slice(r, r + 16)]).toEqual([1, 0.5, 0, 3, 0.7, 0.35, 0, 1, 0.2, 0.2, 0.2, 1, 4, 2, 0.5, 0.7].map(Math.fround));
    expect(a.length).toBe(224 * 16);
  });
  it('codes each finish: matte 0, glass 1, metal 2, gold 3', () => {
    const a = packLooks((['matte', 'glass', 'metal', 'gold'] as const).map((finish, i) => look({ id: 32 + i, finish })));
    expect([0, 1, 2, 3].map((i) => a[i * 16 + 3])).toEqual([0, 1, 2, 3]);
  });
  it('an old city with no looks leaves the texture empty', () => {
    setLooks([look()]); setLooks([]);
    expect([...(LOOKS.value.image.data as Float32Array)].every((v) => v === 0)).toBe(true);
  });
  it('ignores a look outside 32 to 255', () => {
    expect([...packLooks([look({ id: 300 }), look({ id: 5 })])].every((v) => v === 0)).toBe(true);
  });
});
