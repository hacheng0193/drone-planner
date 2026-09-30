import { describe, expect, it, vi } from 'vitest';
import { geocodeAddress, GeocodeError, parseGeocodeResponse } from '../../src/ui/geocode';

const okBody = {
  status: 'OK',
  results: [{ formatted_address: '110台北市信義區信義路五段7號', geometry: { location: { lat: 25.0339, lng: 121.5645 } } }],
};

describe('geocode', () => {
  it('parses the first result', () => {
    expect(parseGeocodeResponse(okBody)).toEqual({ lat: 25.0339, lon: 121.5645, label: '110台北市信義區信義路五段7號' });
  });

  it('returns null for zero results', () => {
    expect(parseGeocodeResponse({ status: 'ZERO_RESULTS', results: [] })).toBeNull();
  });

  it('throws with the API status when denied', () => {
    expect(() => parseGeocodeResponse({ status: 'REQUEST_DENIED', error_message: 'API not enabled' })).toThrow(GeocodeError);
    try {
      parseGeocodeResponse({ status: 'REQUEST_DENIED', error_message: 'API not enabled' });
    } catch (e) {
      expect((e as GeocodeError).status).toBe('REQUEST_DENIED');
    }
  });

  it('calls the Geocoding API with an encoded query', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => okBody });
    const r = await geocodeAddress('台北 101', 'KEY', fetchFn);
    expect(r?.lat).toBe(25.0339);
    const url = new URL(fetchFn.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe('https://maps.googleapis.com/maps/api/geocode/json');
    expect(url.searchParams.get('address')).toBe('台北 101');
    expect(url.searchParams.get('key')).toBe('KEY');
  });

  it('throws on HTTP errors', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(geocodeAddress('x', 'KEY', fetchFn)).rejects.toMatchObject({ status: 'HTTP_500' });
  });
});
