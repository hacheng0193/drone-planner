import { describe, expect, it } from 'vitest';
import { timeZoneAt, utcToZoned, zonedToUtc } from '../../src/engine/time';

describe('time zones', () => {
  it('looks up the IANA zone of a coordinate', () => {
    expect(timeZoneAt(25.033, 121.5654)).toBe('Asia/Taipei');
    expect(timeZoneAt(40.71, -74.0)).toBe('America/New_York');
    expect(timeZoneAt(200, 0)).toBe('UTC');
  });

  it('converts location-local wall time to UTC', () => {
    expect(zonedToUtc({ date: '2026-06-21', minutes: 720 }, 'Asia/Taipei').toISOString()).toBe('2026-06-21T04:00:00.000Z');
    expect(zonedToUtc({ date: '2026-07-01', minutes: 720 }, 'America/New_York').toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(zonedToUtc({ date: '2026-01-15', minutes: 720 }, 'America/New_York').toISOString()).toBe('2026-01-15T17:00:00.000Z');
  });

  it('returns a valid instant inside a DST gap', () => {
    const r = zonedToUtc({ date: '2026-03-08', minutes: 150 }, 'America/New_York');
    expect(['2026-03-08T06:30:00.000Z', '2026-03-08T07:30:00.000Z']).toContain(r.toISOString());
  });

  it('converts UTC back to location-local wall time', () => {
    expect(utcToZoned(new Date('2026-06-21T04:00:00Z'), 'Asia/Taipei')).toEqual({ date: '2026-06-21', minutes: 720 });
    expect(utcToZoned(new Date('2026-06-21T20:30:00Z'), 'Asia/Taipei')).toEqual({ date: '2026-06-22', minutes: 270 });
  });
});
