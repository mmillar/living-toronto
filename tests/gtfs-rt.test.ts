import { describe, expect, it } from 'vitest';
import { statusName } from '../server/src/adapters/transit/_gtfs.ts';

describe('GTFS-realtime stop status', () => {
  it('names the three VehicleStopStatus values and nothing else', () => {
    expect([0, 1, 2, undefined, 7].map(statusName)).toEqual(['arriving', 'stopped', 'moving', undefined, undefined]);
  });
});
