import { horizontalDistance, normalizeDeg360 } from './geo';
import type { SunPosition } from './sun';
import { DRONE_PROFILES } from '../profiles/drones';
import { SHOT_ACTIONS, type Shot } from '../state/project';
import { aimShot } from './planning';

export type LightDirection = 'back' | 'front' | 'side' | 'night' | 'overhead';
export function classifyLight(heading: number, sun: SunPosition): LightDirection {
  if (sun.altitudeDeg <= 0) return 'night';
  if (sun.altitudeDeg >= 80) return 'overhead';
  const angle = Math.abs(((normalizeDeg360(sun.azimuthDeg - heading) + 180) % 360) - 180);
  return angle <= 45 ? 'back' : angle >= 135 ? 'front' : 'side';
}

/** Preserve the user's first waypoint; ties keep the original order. */
export function nearestNeighborShots(shots: readonly Shot[]): Shot[] {
  if (!shots.length) return [];
  const rest = shots.slice(1), ordered = [shots[0]];
  while (rest.length) {
    let nearest = 0;
    for (let i = 1; i < rest.length; i++) {
      if (horizontalDistance(ordered.at(-1)!, rest[i]) < horizontalDistance(ordered.at(-1)!, rest[nearest])) nearest = i;
    }
    ordered.push(rest.splice(nearest, 1)[0]);
  }
  return ordered;
}

export type ShotEdit = Partial<Omit<Shot, 'id' | 'thumbnail' | 'altAgl'>>;
export function editShot(shot: Shot, patch: ShotEdit): Shot {
  const next = { ...shot, ...patch };
  const profile = DRONE_PROFILES.find(p => p.id === next.profileId);
  const profileChanged = next.profileId !== shot.profileId;
  const automaticProfileAim = profileChanged && !!next.target;
  if (!profile || ![next.lat, next.lon, next.height, next.heading, next.pitch, next.holdSec].every(Number.isFinite) ||
    Math.abs(next.lat) > 90 || Math.abs(next.lon) > 180 || next.holdSec < 0 ||
    (!automaticProfileAim && (next.pitch < profile.gimbalPitchRange[0] || next.pitch > profile.gimbalPitchRange[1])) ||
    !Number.isInteger(next.lensIndex) || next.lensIndex < 0 || next.lensIndex >= profile.lenses.length ||
    !SHOT_ACTIONS.includes(next.action) || !['16:9', '4:3'].includes(next.aspect) || Number.isNaN(Date.parse(next.time))) {
    throw new Error('Invalid shot parameters');
  }
  next.heading = normalizeDeg360(next.heading);
  if ((patch.heading !== undefined && next.heading !== shot.heading) || (!profileChanged && patch.pitch !== undefined && next.pitch !== shot.pitch)) {
    if (patch.target === undefined) next.target = null;
  }
  if (next.lat !== shot.lat || next.lon !== shot.lon) next.altAgl = null;
  else if (next.height !== shot.height && shot.altAgl !== null) next.altAgl = shot.altAgl + next.height - shot.height;
  if (['lat', 'lon', 'height', 'heading', 'pitch', 'time', 'profileId', 'lensIndex', 'aspect'].some(k => next[k as keyof Shot] !== shot[k as keyof Shot])) delete next.thumbnail;
  return next.target ? aimShot(next, next.target) : next;
}
