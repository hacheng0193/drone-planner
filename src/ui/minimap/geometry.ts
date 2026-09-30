import { offsetLonLat } from '../../engine/geo';

export type LatLngTuple = [number, number];

/** Ground footprint of the camera's horizontal FOV as a fan polygon: [drone, arc points…] in [lat, lon]. */
export function fovWedge(lon: number, lat: number, headingDeg: number, hfovRad: number, lengthM: number, arcSteps = 8): LatLngTuple[] {
  const half = (hfovRad * 180) / Math.PI / 2;
  const points: LatLngTuple[] = [[lat, lon]];
  for (let i = 0; i <= arcSteps; i++) {
    const bearing = ((headingDeg - half + (2 * half * i) / arcSteps) * Math.PI) / 180;
    const p = offsetLonLat(lon, lat, Math.sin(bearing) * lengthM, Math.cos(bearing) * lengthM);
    points.push([p.lat, p.lon]);
  }
  return points;
}
