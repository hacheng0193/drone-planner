import { describe, expect, it } from 'vitest';
import { parseCoordinates } from '../../src/ui/coords';

describe('parseCoordinates', () => {
  it('accepts "lat, lon" in common formats', () => {
    expect(parseCoordinates('25.0330, 121.5654')).toEqual({ lat: 25.033, lon: 121.5654 });
    expect(parseCoordinates(' 25.0330 121.5654 ')).toEqual({ lat: 25.033, lon: 121.5654 });
    expect(parseCoordinates('-33.8568,151.2153')).toEqual({ lat: -33.8568, lon: 151.2153 });
  });

  it('accepts a Google Maps URL', () => {
    expect(parseCoordinates('https://www.google.com/maps/@25.0339,121.5645,17z')).toEqual({ lat: 25.0339, lon: 121.5645 });
  });

  it('rejects text and out-of-range values', () => {
    expect(parseCoordinates('台北101')).toBeNull();
    expect(parseCoordinates('95, 10')).toBeNull();
    expect(parseCoordinates('10, 190')).toBeNull();
  });
});
