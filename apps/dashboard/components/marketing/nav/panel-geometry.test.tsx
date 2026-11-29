import { describe, expect, it } from 'vitest';
import { placePanel } from './panel-geometry';

const trigger = { offsetLeft: 160, offsetWidth: 80 };

describe('placePanel', () => {
  it('S19: an edge panel starts on the header gutter, not on the screen edge', () => {
    const g = placePanel('edge', trigger, 16);
    expect(g.left).toBe(16);
    expect(g.originX).toBe(160 + 40 - 16);
  });

  it('S20: a trigger panel starts under its trigger whatever the gutter', () => {
    const g = placePanel('trigger', trigger, 16);
    expect(g.left).toBe(160);
    expect(g.originX).toBe(40);
  });
});
