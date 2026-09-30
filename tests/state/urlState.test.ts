import { describe, expect, it } from 'vitest';
import type { ViewState } from '../../src/state/project';
import { decodeViewHash, encodeViewHash } from '../../src/state/urlState';

const view: ViewState = {
  lat: 25.033912,
  lon: 121.564512,
  height: 150.5,
  heading: 90,
  pitch: -20.5,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'air3',
  lensIndex: 1,
  aspect: '4:3',
};

describe('url state', () => {
  it('round-trips a view through the hash', () => {
    const hash = encodeViewHash(view);
    expect(hash.startsWith('#')).toBe(true);
    expect(decodeViewHash(hash)).toEqual(view);
  });

  it('ignores empty or malformed hashes', () => {
    expect(decodeViewHash('')).toBeNull();
    expect(decodeViewHash('#hello')).toBeNull();
    expect(decodeViewHash('#v=1,2,3&t=2026-06-21T10:00:00Z&p=air3.0&a=16:9')).toBeNull();
    expect(decodeViewHash('#v=95,2,3,4,5&t=2026-06-21T10:00:00Z&p=air3.0&a=16:9')).toBeNull();
    expect(decodeViewHash('#v=25,121,3,4,5&t=bad&p=air3.0&a=16:9')).toBeNull();
  });
});
