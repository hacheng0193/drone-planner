import { describe, expect, it } from 'vitest';
import { describeSourceError, sourceStatuses } from '../../src/sources/sourceStatus';

const googleBody = (message: string) => JSON.stringify({ error: { code: 403, message } });

describe('describeSourceError', () => {
  it('explains a Map Tiles API blocked by key restrictions', () => {
    const e = { statusCode: 403, response: googleBody('Requests to this API tile.googleapis.com method google.maps.tiles.v1.MapTilesService.GetRootTileset are blocked.') };
    expect(describeSourceError(e)).toContain('API 限制');
  });

  it('explains a Map Tiles API that is not enabled', () => {
    const e = { statusCode: 403, response: googleBody('Map Tiles API has not been used in project 12345 before or it is disabled.') };
    expect(describeSourceError(e)).toContain('尚未啟用 Map Tiles API');
  });

  it('explains invalid tokens, quota and plain errors', () => {
    expect(describeSourceError({ statusCode: 401, response: '' })).toContain('401');
    expect(describeSourceError({ statusCode: 429, response: '' })).toContain('配額');
    expect(describeSourceError({ statusCode: 400, response: googleBody('API key not valid. Please pass a valid API key.') })).toContain('金鑰無效');
    expect(describeSourceError(new Error('boom'))).toBe('boom');
    expect(describeSourceError(undefined)).toBe('未知錯誤');
  });
});

describe('sourceStatuses', () => {
  const all = [
    { id: 'google', label: 'Google 寫實 3D' },
    { id: 'osm', label: 'Cesium OSM', missingReason: '未設定 VITE_CESIUM_ION_TOKEN' },
  ];

  it('marks the active, failed and unconfigured sources', () => {
    expect(sourceStatuses(all, null, { google: '尚未啟用 Map Tiles API' })).toEqual([
      { id: 'google', label: 'Google 寫實 3D', state: 'unavailable', reason: '尚未啟用 Map Tiles API' },
      { id: 'osm', label: 'Cesium OSM', state: 'unavailable', reason: '未設定 VITE_CESIUM_ION_TOKEN' },
    ]);
    expect(sourceStatuses(all, 'google', {})[0]).toEqual({ id: 'google', label: 'Google 寫實 3D', state: 'active' });
  });

  it('marks configured but untried sources as available', () => {
    const both = [{ id: 'google', label: 'G' }, { id: 'osm', label: 'O' }];
    expect(sourceStatuses(both, 'google', {}).map((s) => s.state)).toEqual(['active', 'available']);
  });
});

describe('describeSourceError for Cesium ion', () => {
  it('explains an ion asset the account cannot access', () => {
    expect(describeSourceError({ statusCode: 404, response: '' })).toContain('Cesium ion');
    expect(describeSourceError({ statusCode: 403, response: JSON.stringify({ code: 'Forbidden', message: 'Access to asset 2275207 is not allowed' }) })).toContain('Asset Depot');
  });
});
