import { getLang, t } from '../../i18n';

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** Label language (and the region that goes with it) for Google 2D map tiles. */
export function googleLanguage(): { language: string; region: string } {
  return getLang() === 'en' ? { language: 'en-US', region: 'US' } : { language: 'zh-TW', region: 'TW' };
}

export interface MinimapTiles {
  url: string;
  attribution: string;
  maxZoom: number;
  /** Providers whose attribution depends on the visible area (Google) supply this. */
  attributionFor?: (bounds: Bounds, zoom: number) => Promise<string>;
  /** Tiles that cannot be expressed as a URL template (e.g. streamed through Cesium ion). */
  createLayer?: () => import('leaflet').Layer;
}

type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export const OSM_TILES: MinimapTiles = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '© OpenStreetMap contributors',
  maxZoom: 19,
};

const GOOGLE = 'https://tile.googleapis.com';

/** Google Map Tiles API 2D roadmap — used with the Google 3D scene so both come from the same provider. */
export async function createGoogleTiles(apiKey: string, fetchFn: FetchLike = fetch): Promise<MinimapTiles> {
  const res = await fetchFn(`${GOOGLE}/v1/createSession?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mapType: 'roadmap', ...googleLanguage() }),
  });
  if (!res.ok) throw new Error(t('err.googleSession', { status: res.status }));
  const { session } = (await res.json()) as { session?: string };
  if (!session) throw new Error(t('err.googleSessionMissing'));
  const auth = `session=${encodeURIComponent(session)}&key=${encodeURIComponent(apiKey)}`;
  return {
    url: `${GOOGLE}/v1/2dtiles/{z}/{x}/{y}?${auth}`,
    attribution: 'Google',
    maxZoom: 20,
    attributionFor: async (b, zoom) => {
      const params = new URLSearchParams({
        session,
        key: apiKey,
        zoom: String(zoom),
        north: String(b.north),
        south: String(b.south),
        east: String(b.east),
        west: String(b.west),
      });
      const r = await fetchFn(`${GOOGLE}/tile/v1/viewport?${params}`);
      const { copyright } = (r.ok ? await r.json() : {}) as { copyright?: string };
      return copyright ? `Google · ${copyright}` : 'Google';
    },
  };
}
