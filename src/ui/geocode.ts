import { getLang, t } from '../i18n';

export interface GeocodeResult {
  lat: number;
  lon: number;
  label: string;
}

export class GeocodeError extends Error {
  constructor(
    readonly status: string,
    message: string,
  ) {
    super(message);
    this.name = 'GeocodeError';
  }
}

interface RawGeocode {
  status?: string;
  error_message?: string;
  results?: { formatted_address?: string; geometry?: { location?: { lat?: number; lng?: number } } }[];
}

export type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export function parseGeocodeResponse(json: unknown): GeocodeResult | null {
  const r = (json ?? {}) as RawGeocode;
  if (r.status === 'ZERO_RESULTS') return null;
  if (r.status !== 'OK') throw new GeocodeError(r.status ?? 'INVALID', r.error_message ?? t('geocode.failed', { status: r.status ?? t('geocode.unknownStatus') }));
  const first = r.results?.[0];
  const loc = first?.geometry?.location;
  if (!first || typeof loc?.lat !== 'number' || typeof loc.lng !== 'number') return null;
  return { lat: loc.lat, lon: loc.lng, label: first.formatted_address ?? `${loc.lat}, ${loc.lng}` };
}

export async function geocodeAddress(query: string, apiKey: string, fetchFn: FetchLike = fetch): Promise<GeocodeResult | null> {
  const params = new URLSearchParams({ address: query, key: apiKey, language: getLang() === 'en' ? 'en' : 'zh-TW' });
  const res = await fetchFn(`https://maps.googleapis.com/maps/api/geocode/json?${params}`);
  if (!res.ok) throw new GeocodeError(`HTTP_${res.status}`, t('geocode.http', { status: res.status }));
  return parseGeocodeResponse(await res.json());
}
