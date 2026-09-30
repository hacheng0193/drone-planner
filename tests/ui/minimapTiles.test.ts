import { describe, expect, it, vi } from 'vitest';
import { createGoogleTiles, OSM_TILES } from '../../src/ui/minimap/tiles';

describe('minimap tiles', () => {
  it('creates a Google 2D session and builds tile URLs with it', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ session: 'S1', expiry: '9999' }) });
    const tiles = await createGoogleTiles('KEY', fetchFn);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://tile.googleapis.com/v1/createSession?key=KEY');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ mapType: 'roadmap', language: 'zh-TW' });
    expect(tiles.url).toBe('https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=S1&key=KEY');
  });

  it('fetches viewport copyright for Google attribution', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ session: 'S1' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ copyright: 'Map data ©2026 Google' }) });
    const tiles = await createGoogleTiles('KEY', fetchFn);
    const text = await tiles.attributionFor!({ north: 25.1, south: 25.0, east: 121.6, west: 121.5 }, 16);
    expect(text).toBe('Google · Map data ©2026 Google');
    const url = new URL(fetchFn.mock.calls[1][0] as string);
    expect(url.pathname).toBe('/tile/v1/viewport');
    expect(url.searchParams.get('zoom')).toBe('16');
    expect(url.searchParams.get('session')).toBe('S1');
  });

  it('reports why a Google session could not be created', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: { message: 'blocked' } }) });
    await expect(createGoogleTiles('KEY', fetchFn)).rejects.toThrow('403');
  });

  it('credits OpenStreetMap for the fallback tiles', () => {
    expect(OSM_TILES.attribution).toContain('OpenStreetMap');
  });
});
