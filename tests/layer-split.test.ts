import { describe, expect, it } from 'vitest';
import { LAYERS, layerOfEntity } from '../web/src/live/layers.ts';

const e = (kind: string) => ({ id: 'x', kind, source: 's', basis: 'observed', label: '', lat: 0, lon: 0, t: 0, props: {} }) as any;

describe('subway, streetcars and buses are separate layers', () => {
  it('puts each kind in its own layer', () => {
    expect(layerOfEntity(e('subway'))?.id).toBe('subway');
    expect(layerOfEntity(e('lightrail'))?.id).toBe('lightrail');
    expect(layerOfEntity(e('bus'))?.id).toBe('bus');
  });
  it('keeps no combined subway-and-light-rail layer', () => {
    expect(LAYERS.find((l) => l.kinds?.includes('subway') && l.kinds?.includes('lightrail'))).toBeUndefined();
  });
});
