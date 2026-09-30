export interface LatLon {
  lat: number;
  lon: number;
}

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
const AT_PATTERN = new RegExp(`@${NUM},${NUM}`);
const PLAIN_PATTERN = new RegExp(`^${NUM}\\s*[,\\s]\\s*${NUM}$`);

/** Accepts "lat, lon", "lat lon" or a Google Maps URL containing "@lat,lon". */
export function parseCoordinates(text: string): LatLon | null {
  const t = text.trim();
  const m = t.match(AT_PATTERN) ?? t.match(PLAIN_PATTERN);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}
