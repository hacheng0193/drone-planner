import { describe, expect, it } from 'vitest';
import { ionTokensFromEnv, shuffled } from '../../src/sources/ionTokens';

describe('ionTokensFromEnv', () => {
  it('collects the base token and numbered extras, skipping blanks and duplicates', () => {
    const env = {
      VITE_CESIUM_ION_TOKEN: ' aaa ',
      VITE_CESIUM_ION_TOKEN_1: 'bbb',
      VITE_CESIUM_ION_TOKEN_2: '',
      VITE_CESIUM_ION_TOKEN_3: 'aaa',
      VITE_GOOGLE_MAPS_KEY: 'not-a-token',
    };
    expect(ionTokensFromEnv(env)).toEqual(['aaa', 'bbb']);
  });

  it('returns nothing when no token is configured', () => {
    expect(ionTokensFromEnv({})).toEqual([]);
  });
});

describe('shuffled', () => {
  it('returns a permutation driven by the random source, without mutating the input', () => {
    const input = ['a', 'b', 'c'];
    // Math.random stub that always picks index 0 in Fisher–Yates → rotates elements.
    expect(shuffled(input, () => 0)).toEqual(['b', 'c', 'a']);
    expect(shuffled(input, () => 0.999)).toEqual(['a', 'b', 'c']);
    expect(input).toEqual(['a', 'b', 'c']);
  });
});
