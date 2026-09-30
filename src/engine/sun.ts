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
