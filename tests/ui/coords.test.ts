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

import { isGoogleMapsShortLink } from '../../src/ui/coords';

describe('parseCoordinates with Google Maps URLs', () => {
  it('prefers the place pin (!3d/!4d) over the map centre (@)', () => {
    const url =
      'https://www.google.com/maps/place/%E5%8F%B0%E5%8C%97101/@25.0339639,121.5618365,17z/data=!3m1!4b1!4m6!3m5!1s0x3442abb6da9c9e1f:0x1206bcf082fd10a6!8m2!3d25.033976!4d121.5645389!16zL20vMDFnNnFm?entry=ttu';
    expect(parseCoordinates(url)).toEqual({ lat: 25.033976, lon: 121.5645389 });
  });

  it('reads the map centre from @lat,lon including 3D and Street View URLs', () => {
    expect(parseCoordinates('https://www.google.com/maps/@25.0339,121.5645,500a,35y,120h,60t/data=!3m1!1e3')).toEqual({ lat: 25.0339, lon: 121.5645 });
    expect(parseCoordinates('https://www.google.com.tw/maps/@-33.8568,151.2153,3a,75y,90t')).toEqual({ lat: -33.8568, lon: 151.2153 });
  });

  it('reads query-style URLs', () => {
    expect(parseCoordinates('https://maps.google.com/?q=25.0339,121.5645')).toEqual({ lat: 25.0339, lon: 121.5645 });
    expect(parseCoordinates('https://maps.google.com/maps?ll=25.0339,121.5645&z=17')).toEqual({ lat: 25.0339, lon: 121.5645 });
    expect(parseCoordinates('https://www.google.com/maps/search/?api=1&query=25.0339%2C121.5645')).toEqual({ lat: 25.0339, lon: 121.5645 });
    expect(parseCoordinates('https://www.google.com/maps/search/25.0339,+121.5645?entry=ttu')).toEqual({ lat: 25.0339, lon: 121.5645 });
  });

  it('does not treat a place URL without coordinates as coordinates', () => {
    expect(parseCoordinates('https://www.google.com/maps/place/Taipei+101')).toBeNull();
  });

  it('recognises share short links that carry no coordinates', () => {
    expect(isGoogleMapsShortLink('https://maps.app.goo.gl/AbCdEf123')).toBe(true);
    expect(isGoogleMapsShortLink('https://goo.gl/maps/AbCdEf123')).toBe(true);
    expect(isGoogleMapsShortLink('https://www.google.com/maps/@25.03,121.56,17z')).toBe(false);
  });
});
