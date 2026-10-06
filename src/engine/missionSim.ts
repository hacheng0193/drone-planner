import { Cartesian3, Cartographic, Math as CM } from 'cesium';
import type { GeoPosition, Shot } from '../state/project';
import { normalizeDeg360 } from './geo';

/** Mirrors what the exported WPML asks the aircraft to do (see export/wpml.ts). */
export const ACCELERATION = 2; // m/s², start and stop at every waypoint (toPointAndStop…)
export const PHOTO_SECONDS = 1;
const TURN_RATE = 90; // °/s, only for legs without horizontal or vertical travel
const MIN_TURN_SECONDS = 0.5;

export type MissionPhase = 'approach' | 'fly' | 'action' | 'hover';

interface Pose { lat: number; lon: number; height: number; heading: number; pitch: number; }

interface Segment {
  start: number;
  end: number;
  phase: MissionPhase;
  /** Waypoint this segment flies to or happens at. */
  index: number;
  from: Pose;
  to: Pose;
  /** Straight-line length; 0 for actions, hovers and turns in place. */
  distance: number;
  lensIndex: number;
  recording: boolean;
}

export interface Mission {
  duration: number;
  /** Time the aircraft stops at each waypoint. */
  arrivals: number[];
  /** End of the take-off leg (0 without a take-off point); its timing depends on the DJI template. */
  approachEnd: number;
  speed: number;
  segments: Segment[];
}

export interface MissionSample extends Pose {
  lensIndex: number;
  phase: MissionPhase;
  index: number;
  recording: boolean;
  /** Ground-truth speed along the leg, m/s. */
  speed: number;
}

/** Shortest signed heading change from a to b, degrees in (-180, 180]. */
export function headingDelta(a: number, b: number): number {
  const d = ((b - a) % 360 + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}

/** Time to cover `distance` from rest to rest under a trapezoidal (or triangular) speed profile. */
export function legDuration(distance: number, vmax: number, accel = ACCELERATION): number {
  if (distance <= 0) return 0;
  const rampDistance = vmax * vmax / accel;
  return distance >= rampDistance ? distance / vmax + vmax / accel : 2 * Math.sqrt(distance / accel);
}

/** Distance travelled and current speed `t` seconds into a leg of `distance`. */
function legProgress(t: number, distance: number, vmax: number): { s: number; v: number } {
  const total = legDuration(distance, vmax);
  if (total === 0) return { s: 0, v: 0 };
  t = Math.max(0, Math.min(total, t));
  const peak = Math.min(vmax, Math.sqrt(distance * ACCELERATION));
  const ramp = peak / ACCELERATION, rampDistance = peak * ramp / 2;
  if (t < ramp) return { s: ACCELERATION * t * t / 2, v: ACCELERATION * t };
  if (t <= total - ramp) return { s: rampDistance + peak * (t - ramp), v: peak };
  const left = total - t;
  return { s: distance - ACCELERATION * left * left / 2, v: ACCELERATION * left };
}

const pose = (s: Pick<Shot, 'lat' | 'lon' | 'height' | 'heading' | 'pitch'>): Pose =>
  ({ lat: s.lat, lon: s.lon, height: s.height, heading: s.heading, pitch: s.pitch });
const ecef = (p: Pose) => Cartesian3.fromDegrees(p.lon, p.lat, p.height);

export function buildMission(shots: readonly Shot[], takeoff: GeoPosition | null | undefined, speed: number): Mission {
  if (!shots.length) throw new Error('A mission needs at least one waypoint');
  if (!(speed > 0)) throw new Error('Invalid speed');
  const segments: Segment[] = [];
  const arrivals: number[] = [];
  let time = 0;
  let recording = false;
  const push = (phase: MissionPhase, index: number, from: Pose, to: Pose, lensIndex: number) => {
    const distance = Cartesian3.distance(ecef(from), ecef(to));
    const turn = Math.abs(headingDelta(from.heading, to.heading)) + Math.abs(to.pitch - from.pitch);
    const duration = distance > 0 ? legDuration(distance, speed)
      : phase === 'action' || phase === 'hover' ? 0 : turn > 0 ? Math.max(MIN_TURN_SECONDS, turn / TURN_RATE) : 0;
    segments.push({ start: time, end: time + duration, phase, index, from, to, distance, lensIndex, recording });
    time += duration;
  };
  const hold = (phase: 'action' | 'hover', index: number, at: Pose, lensIndex: number, seconds: number) => {
    segments.push({ start: time, end: time + seconds, phase, index, from: at, to: at, distance: 0, lensIndex, recording });
    time += seconds;
  };

  const first = shots[0];
  if (takeoff) {
    // Vertical climb then a straight leg: an approximation, the real behaviour comes from the template.
    const ground: Pose = { ...takeoff, heading: first.heading, pitch: first.pitch };
    const climbed: Pose = { ...ground, height: first.height };
    push('approach', 0, ground, climbed, first.lensIndex);
    push('approach', 0, climbed, pose(first), first.lensIndex);
  }
  const approachEnd = time;

  shots.forEach((shot, i) => {
    if (i > 0) push('fly', i, pose(shots[i - 1]), pose(shot), shots[i - 1].lensIndex);
    arrivals.push(time);
    const at = pose(shot);
    if (shot.action === 'photo') hold('action', i, at, shot.lensIndex, PHOTO_SECONDS);
    if (shot.action === 'videoStart') recording = true;
    if (shot.action === 'videoStop') recording = false;
    hold('hover', i, at, shot.lensIndex, shot.holdSec);
  });
  return { duration: time, arrivals, approachEnd, speed, segments };
}

export function sampleMission(mission: Mission, t: number): MissionSample {
  t = Math.max(0, Math.min(mission.duration, t));
  // Prefer the segment that is in progress; zero-length segments only win when nothing else covers t.
  const seg = mission.segments.find(s => t >= s.start && t < s.end)
    ?? [...mission.segments].reverse().find(s => t >= s.start)!;
  const base = { phase: seg.phase, index: seg.index, lensIndex: seg.lensIndex, recording: seg.recording };
  if (seg.phase === 'action' || seg.phase === 'hover') return { ...seg.to, ...base, speed: 0 };
  const elapsed = t - seg.start, duration = seg.end - seg.start;
  let f: number, v = 0;
  if (seg.distance > 0) {
    const p = legProgress(elapsed, seg.distance, mission.speed);
    f = p.s / seg.distance; v = p.v;
  } else f = duration > 0 ? elapsed / duration : 1;
  const c = Cartographic.fromCartesian(Cartesian3.lerp(ecef(seg.from), ecef(seg.to), f, new Cartesian3()));
  return {
    lat: CM.toDegrees(c.latitude),
    lon: CM.toDegrees(c.longitude),
    height: c.height,
    heading: normalizeDeg360(seg.from.heading + headingDelta(seg.from.heading, seg.to.heading) * f),
    pitch: seg.from.pitch + (seg.to.pitch - seg.from.pitch) * f,
    ...base,
    speed: v,
  };
}
