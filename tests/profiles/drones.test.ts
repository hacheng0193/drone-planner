import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_ID, DRONE_PROFILES, getLens, getProfile } from '../../src/profiles/drones';

describe('drone profiles', () => {
  it('has unique ids and sane data', () => {
    const ids = DRONE_PROFILES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of DRONE_PROFILES) {
      expect(p.lenses.length).toBeGreaterThan(0);
      expect(p.gimbalPitchRange[0]).toBeLessThan(p.gimbalPitchRange[1]);
      expect(p.maxAglMeters).toBeGreaterThan(0);
    }
  });

  it('falls back to the default profile and first lens', () => {
    expect(getProfile('does-not-exist').id).toBe(DEFAULT_PROFILE_ID);
    const air3 = getProfile('air3');
    expect(getLens(air3, 1).focal35).toBe(70);
    expect(getLens(air3, 9)).toBe(air3.lenses[0]);
  });
});
