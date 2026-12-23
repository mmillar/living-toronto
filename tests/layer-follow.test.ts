import { describe, expect, it } from 'vitest';
import { canFollow, nextToFollow } from '../web/src/live/layers.ts';
import type { Entity } from '../shared/model.ts';

describe('following things in a layer', () => {
  const ids = ['a', 'b', 'c', 'd'];
  it('starts with a random one', () => {
    expect(nextToFollow(ids, undefined, () => 0)).toBe('a');
    expect(nextToFollow(ids, undefined, () => 0.99)).toBe('d');
  });
  it('then goes through them in order, round to the start', () => {
    expect(nextToFollow(ids, 'b', () => 0)).toBe('c');
    expect(nextToFollow(ids, 'd', () => 0)).toBe('a');
  });
  it('carries on from where the last one would have been when it has gone', () => {
    expect(nextToFollow(['a', 'c', 'd'], 'b', () => 0)).toBe('c');
    expect(nextToFollow(['a', 'c'], 'z', () => 0)).toBe('a');
  });
  it('has nothing to follow in an empty layer', () => { expect(nextToFollow([], 'a', () => 0)).toBeUndefined(); });
  it('never follows a parked plane from a layer count', () => {
    const plane = (props: Record<string, unknown>): Entity => ({ id: 'x', kind: 'aircraft', source: 'aircraft', label: 'x', lat: 43.68, lon: -79.62, t: 0, basis: 'observed', props });
    expect(canFollow(plane({ parked: true, live: 'aircraft:x' }))).toBe(false);
    expect(canFollow(plane({}))).toBe(true);
  });
});
