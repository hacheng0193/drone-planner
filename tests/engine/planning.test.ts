import { describe, expect, it } from 'vitest';
import { viewDiffers } from '../../src/engine/planning';
import type { ViewState } from '../../src/state/project';

const view: ViewState = { lat: 25, lon: 121, height: 100, heading: 359.8, pitch: -20, time: '2026-10-06T08:00:00Z', profileId: 'air3', lensIndex: 0, aspect: '16:9' };

describe('viewDiffers', () => {
  it('ignores time and sub-threshold jitter, including across north', () => {
    expect(viewDiffers(view, { ...view, time: '2027-01-01T00:00:00Z', heading: 0.1, height: 100.2, lat: 25.000001 })).toBe(false);
  });

  it('detects moves, turns, gimbal and lens changes', () => {
    for (const patch of [{ lat: 25.0001 }, { lon: 121.0001 }, { height: 101 }, { heading: 10 }, { pitch: -25 }, { lensIndex: 1 }, { aspect: '4:3' as const }, { profileId: 'mini4pro' }])
      expect(viewDiffers(view, { ...view, ...patch }), JSON.stringify(patch)).toBe(true);
  });
});
