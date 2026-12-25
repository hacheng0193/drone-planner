import { getPosition, getTimes } from 'suncalc';
import { utcToZoned, zonedToUtc } from './time';

export interface SunPosition {
  /** Degrees clockwise from north. */
  azimuthDeg: number;
  /** Apparent altitude in degrees; negative is below the horizon. */
  altitudeDeg: number;
}

export type LightPhase = 'night' | 'blue' | 'golden' | 'day';

export interface PhaseSegment {
  startMin: number;
  endMin: number;
  phase: LightPhase;
}

export interface SunEvents {
  /** Local minutes since midnight, or null when the event doesn't happen. */
  sunrise: number | null;
  sunset: number | null;
}

// suncalc v2 already returns degrees with north-based azimuth.
export function sunPosition(instant: Date, lat: number, lon: number): SunPosition {
  const p = getPosition(instant, lat, lon);
  return { azimuthDeg: p.azimuth, altitudeDeg: p.altitude };
}

export function lightPhase(altitudeDeg: number): LightPhase {
  if (altitudeDeg < -6) return 'night';
  if (altitudeDeg < -4) return 'blue';
  if (altitudeDeg < 6) return 'golden';
  return 'day';
}

export function dayPhaseSegments(date: string, timeZone: string, lat: number, lon: number, stepMin = 5): PhaseSegment[] {
  const segments: PhaseSegment[] = [];
  for (let m = 0; m < 1440; m += stepMin) {
    const instant = zonedToUtc({ date, minutes: m + stepMin / 2 }, timeZone);
    const phase = lightPhase(sunPosition(instant, lat, lon).altitudeDeg);
    const last = segments.at(-1);
    if (last && last.phase === phase) last.endMin = m + stepMin;
    else segments.push({ startMin: m, endMin: m + stepMin, phase });
  }
  return segments;
}

export function sunEvents(date: string, timeZone: string, lat: number, lon: number): SunEvents {
  const t = getTimes(zonedToUtc({ date, minutes: 720 }, timeZone), lat, lon);
  const toLocal = (d: Date | null) => (d ? utcToZoned(d, timeZone).minutes : null);
  return { sunrise: toLocal(t.sunrise), sunset: toLocal(t.sunset) };
}

export type LightMoment = 'sunrise' | 'morningGolden' | 'noon' | 'eveningGolden' | 'sunset' | 'blue' | 'night';
export const LIGHT_MOMENTS: readonly LightMoment[] = ['sunrise', 'morningGolden', 'noon', 'eveningGolden', 'sunset', 'blue', 'night'];

/**
 * The times of day a photographer jumps to, as local minutes since midnight; null when the
 * sun does not reach that point on this date (polar day or night).
 */
export function lightMoments(date: string, timeZone: string, lat: number, lon: number): Record<LightMoment, number | null> {
  const t = getTimes(zonedToUtc({ date, minutes: 720 }, timeZone), lat, lon);
  const toLocal = (d: Date | null) => (d ? utcToZoned(d, timeZone).minutes : null);
  const between = (a: Date | null, b: Date | null, k: number) => (a && b ? new Date(a.getTime() + (b.getTime() - a.getTime()) * k) : null);
  return {
    sunrise: toLocal(t.sunrise),
    // Halfway through each golden hour, when the sun is about 3° up.
    morningGolden: toLocal(between(t.sunrise, t.goldenHourEnd, 0.5)),
    noon: toLocal(t.solarNoon),
    eveningGolden: toLocal(between(t.goldenHour, t.sunset, 0.5)),
    sunset: toLocal(t.sunset),
    // Late in civil twilight (about −5°), inside what lightPhase() calls the blue hour.
    blue: toLocal(between(t.sunset, t.dusk, 0.8)),
    // Fully dark (the sun 18° down): the sky is black and the city is on its own lights.
    night: toLocal(t.night),
  };
}
