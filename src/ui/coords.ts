export interface LatLon {
  lat: number;
  lon: number;
}

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
/** "lat,lon" as it appears inside URLs, e.g. "25.03,121.56" or "25.03, +121.56". */
const PAIR = `${NUM}\\s*,\\s*\\+?\\s*${NUM}`;

// Tried in order; the first match wins.
const PATTERNS: RegExp[] = [
  // Place page pin: …!3d25.033976!4d121.5645389 (more precise than the map centre).
  new RegExp(`!3d${NUM}!4d${NUM}`),
  // Query parameters: ?q=, ?ll=, ?query=, ?center=
  new RegExp(`[?&](?:q|ll|query|center)=${PAIR}`),
  // Map centre: /maps/@25.03,121.56,17z (also 3D and Street View URLs)
  new RegExp(`@${PAIR}`),
  // Search path: /maps/search/25.03,+121.56
  new RegExp(`/maps/(?:search|place)/${PAIR}`),
  // Plain "lat, lon" or "lat lon"
  new RegExp(`^${NUM}\\s*[,\\s]\\s*${NUM}$`),
];

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return text;
  }
}

/** Accepts plain coordinates or a full Google Maps URL (place, map view, search or query link). */
export function parseCoordinates(text: string): LatLon | null {
  const t = decode(text.trim());
  for (const pattern of PATTERNS) {
    const m = t.match(pattern);
    if (!m) continue;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat, lon };
  }
  return null;
}

/** Share-button short links carry no coordinates and cannot be expanded from the browser (CORS). */
export function isGoogleMapsShortLink(text: string): boolean {
  return /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(text.trim());
}
