/** Mean Earth radius (m); used for both local offsets and distances so they agree. */
export const EARTH_RADIUS_M = 6371008.8;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export interface LonLat {
  lon: number;
  lat: number;
}

export function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function normalizeDeg360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Moves a point by a small local east/north offset in meters. */
export function offsetLonLat(lon: number, lat: number, east: number, north: number): LonLat {
  const dLat = north / EARTH_RADIUS_M;
  const dLon = east / (EARTH_RADIUS_M * Math.cos(toRad(lat)));
  return { lon: normalizeLon(lon + toDeg(dLon)), lat: lat + toDeg(dLat) };
}

/** Great-circle (haversine) distance in meters. */
export function horizontalDistance(a: LonLat, b: LonLat): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial great-circle bearing from `a` to `b`, in degrees clockwise from north, [0, 360). */
export function bearingDeg(a: LonLat, b: LonLat): number {
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLon);
  return normalizeDeg360(toDeg(Math.atan2(y, x)));
}
