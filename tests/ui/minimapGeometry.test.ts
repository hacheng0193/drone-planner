import { describe, expect, it } from 'vitest';
import { horizontalDistance } from '../../src/engine/geo';
import { fovWedge } from '../../src/ui/minimap/geometry';

describe('fovWedge', () => {
  const hfov = (70 * Math.PI) / 180;

  it('starts at the drone and fans out to the given length', () => {
    const w = fovWedge(121.56, 25.04, 0, hfov, 300);
    expect(w[0]).toEqual([25.04, 121.56]);
    for (const [lat, lon] of w.slice(1)) {
      expect(horizontalDistance({ lon: 121.56, lat: 25.04 }, { lon, lat })).toBeCloseTo(300, 0);
    }
  });

  it('points along the heading', () => {
    const north = fovWedge(121.56, 25.04, 0, hfov, 300);
    const mid = north[Math.floor(north.length / 2)];
    expect(mid[0]).toBeGreaterThan(25.04);
    expect(mid[1]).toBeCloseTo(121.56, 6);
    const east = fovWedge(121.56, 25.04, 90, hfov, 300);
    const midEast = east[Math.floor(east.length / 2)];
    expect(midEast[1]).toBeGreaterThan(121.56);
    expect(midEast[0]).toBeCloseTo(25.04, 6);
  });

  it('spans the horizontal field of view', () => {
    const w = fovWedge(121.56, 25.04, 0, hfov, 300);
    const [, left] = w;
    const right = w[w.length - 1];
    const bearing = ([lat, lon]: [number, number]) => (Math.atan2(lon - 121.56, lat - 25.04) * 180) / Math.PI;
    // Longitude degrees are shorter than latitude degrees, so compare loosely.
    expect(bearing(left)).toBeLessThan(-30);
    expect(bearing(right)).toBeGreaterThan(30);
  });
});
