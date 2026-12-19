import { describe, expect, it } from 'vitest';
import { LAYERS } from '../web/src/live/layers.ts';
import { iconPath } from '../web/src/live/world.ts';

describe('trees can be switched off', () => {
  it('has a Trees layer under Nature, on at first, with its own icon', () => {
    const t = LAYERS.find((l) => l.id === 'trees');
    expect(t).toMatchObject({ name: 'Trees', group: 'Nature', on: true, icon: 'tree' });
    expect(iconPath('tree')).not.toBe(iconPath('dot'));
  });
});
