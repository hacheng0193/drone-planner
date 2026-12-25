import { describe, expect, it } from 'vitest';
import { bearingDeg, horizontalDistance, normalizeDeg360, normalizeLon, offsetLonLat } from '../../src/engine/geo';

describe('geo', () => {
  it('measures 0.001° of latitude as ~111.195 m', () => {
    expect(horizontalDistance({ lon: 121, lat: 25 }, { lon: 121, lat: 25.001 })).toBeCloseTo(111.195, 2);
  });

  it('offsets north and east consistently with distance', () => {
    const start = { lon: 121.5645, lat: 25.0339 };
    const north = offsetLonLat(start.lon, start.lat, 0, 100);
    expect(horizontalDistance(start, north)).toBeCloseTo(100, 2);
    expect(north.lon).toBeCloseTo(start.lon, 9);

    const east = offsetLonLat(10, 60, 100, 0);
    expect(horizontalDistance({ lon: 10, lat: 60 }, east)).toBeCloseTo(100, 1);
  });

  it('wraps longitude across the antimeridian', () => {
    expect(normalizeLon(190)).toBeCloseTo(-170, 9);
    expect(normalizeLon(-190)).toBeCloseTo(170, 9);
    expect(offsetLonLat(179.9999, 0, 100, 0).lon).toBeLessThan(-179);
  });

  it('normalizes headings into [0, 360)', () => {
    expect(normalizeDeg360(-10)).toBe(350);
    expect(normalizeDeg360(370)).toBe(10);
    expect(normalizeDeg360(360)).toBe(0);
  });
});

describe('bearingDeg', () => {
  const here = { lat: 25.033, lon: 121.5654 };
  it('points along the compass for the four cardinal neighbours', () => {
    expect(bearingDeg(here, { lat: 25.043, lon: 121.5654 })).toBeCloseTo(0, 5);
    expect(bearingDeg(here, { lat: 25.033, lon: 121.5754 })).toBeCloseTo(90, 1);
    expect(bearingDeg(here, { lat: 25.023, lon: 121.5654 })).toBeCloseTo(180, 5);
    expect(bearingDeg(here, { lat: 25.033, lon: 121.5554 })).toBeCloseTo(270, 1);
  });
  it('stays within 0–360 across the antimeridian', () => {
    const b = bearingDeg({ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 });
    expect(b).toBeCloseTo(90, 5);
  });
});
