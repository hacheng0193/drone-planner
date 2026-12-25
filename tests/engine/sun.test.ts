import { describe, expect, it } from 'vitest';
import { dayPhaseSegments, lightMoments, lightPhase, sunEvents, sunPosition } from '../../src/engine/sun';
import { zonedToUtc } from '../../src/engine/time';

const TAIPEI = { lat: 25.033, lon: 121.5654, tz: 'Asia/Taipei' };

describe('sun', () => {
  it('matches known sunrise azimuth in Taipei on the solstice', () => {
    const p = sunPosition(new Date('2026-06-20T21:04:37Z'), TAIPEI.lat, TAIPEI.lon);
    expect(p.azimuthDeg).toBeCloseTo(63.5, 0);
    expect(Math.abs(p.altitudeDeg)).toBeLessThan(1);
  });

  it('is nearly overhead at solar noon (~88.4°)', () => {
    expect(sunPosition(new Date('2026-06-21T03:55:30Z'), TAIPEI.lat, TAIPEI.lon).altitudeDeg).toBeCloseTo(88.4, 0);
  });

  it('classifies light phases by altitude', () => {
    expect(lightPhase(-10)).toBe('night');
    expect(lightPhase(-6)).toBe('blue');
    expect(lightPhase(-5)).toBe('blue');
    expect(lightPhase(-4)).toBe('golden');
    expect(lightPhase(5.9)).toBe('golden');
    expect(lightPhase(6)).toBe('day');
  });

  it('splits a local day into contiguous phase segments', () => {
    const segs = dayPhaseSegments('2026-06-21', TAIPEI.tz, TAIPEI.lat, TAIPEI.lon);
    expect(segs[0].startMin).toBe(0);
    expect(segs.at(-1)!.endMin).toBe(1440);
    for (let i = 1; i < segs.length; i++) expect(segs[i].startMin).toBe(segs[i - 1].endMin);
    const at = (m: number) => segs.find((s) => s.startMin <= m && m < s.endMin)!.phase;
    expect(at(0)).toBe('night');
    expect(at(300)).toBe('golden');
    expect(at(720)).toBe('day');
  });

  it('reports local sunrise/sunset minutes, null during polar day', () => {
    const e = sunEvents('2026-06-21', TAIPEI.tz, TAIPEI.lat, TAIPEI.lon);
    expect(Math.abs(e.sunrise! - 305)).toBeLessThan(3);
    expect(e.sunset!).toBeGreaterThan(1110);
    expect(e.sunset!).toBeLessThan(1140);
    expect(sunEvents('2026-06-21', 'Europe/Oslo', 69.65, 18.96).sunrise).toBeNull();
  });
});

describe('lightMoments', () => {
  const day = '2026-12-24';
  const m = lightMoments(day, TAIPEI.tz, TAIPEI.lat, TAIPEI.lon);
  const altitudeAt = (minutes: number) => sunPosition(zonedToUtc({ date: day, minutes }, TAIPEI.tz), TAIPEI.lat, TAIPEI.lon).altitudeDeg;

  it('orders the moments through the day', () => {
    const order = [m.sunrise, m.morningGolden, m.noon, m.eveningGolden, m.sunset, m.blue, m.night];
    for (const v of order) expect(v).not.toBeNull();
    for (let i = 1; i < order.length; i++) expect(order[i]!).toBeGreaterThan(order[i - 1]!);
  });

  it('lands each jump in the light it is named after', () => {
    expect(lightPhase(altitudeAt(m.morningGolden!))).toBe('golden');
    expect(lightPhase(altitudeAt(m.eveningGolden!))).toBe('golden');
    expect(lightPhase(altitudeAt(m.blue!))).toBe('blue');
    expect(lightPhase(altitudeAt(m.night!))).toBe('night');
    expect(altitudeAt(m.night!)).toBeLessThan(-17);
    expect(lightPhase(altitudeAt(m.noon!))).toBe('day');
    expect(Math.abs(altitudeAt(m.sunset!))).toBeLessThan(1.5);
  });

  it('has no night jump where midsummer never gets dark', () => {
    expect(lightMoments('2026-06-21', 'Europe/London', 51.5, -0.12).night).toBeNull();
  });

  it('reports no sunrise or sunset in the polar night', () => {
    const polar = lightMoments('2026-12-24', 'Arctic/Longyearbyen', 78.22, 15.65);
    expect(polar.sunrise).toBeNull();
    expect(polar.sunset).toBeNull();
    expect(polar.eveningGolden).toBeNull();
  });
});
