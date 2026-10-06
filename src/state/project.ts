import type { OutputAspect } from '../engine/camera';
import { DEFAULT_PROFILE_ID } from '../profiles/drones';

export const SCHEMA_VERSION = 1;

export type ShotAction = 'photo' | 'videoStart' | 'videoStop' | 'none';
export const SHOT_ACTIONS: readonly ShotAction[] = ['photo', 'videoStart', 'videoStop', 'none'];

export interface GeoPosition { lat: number; lon: number; height: number; }

/** Everything needed to reproduce one camera view. */
export interface ViewState {
  lat: number;
  lon: number;
  /** WGS84 ellipsoidal height, meters. */
  height: number;
  heading: number;
  /** Gimbal pitch in degrees; negative looks down. */
  pitch: number;
  /** ISO 8601 UTC instant. */
  time: string;
  profileId: string;
  lensIndex: number;
  aspect: OutputAspect;
}

export interface Shot extends ViewState {
  target?: GeoPosition | null;
  id: string;
  /** Height above ground when captured; null if ground was unknown. */
  altAgl: number | null;
  action: ShotAction;
  holdSec: number;
  /** Small JPEG data URL; kept local only (see spec: Google tiles ToS). */
  thumbnail?: string;
}

export interface Project {
  /** Model surface estimate or manually entered WGS84 takeoff reference. */
  takeoff?: GeoPosition | null;
  id: string;
  schemaVersion: number;
  name: string;
  /** Reserved for cloud accounts; always null for now. */
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
  droneProfileId: string;
  dateTime: string;
  lastView: ViewState | null;
  shots: Shot[];
  /** Mission cruise speed (m/s), shared by the DJI export and the route preview. */
  flightSpeed: number;
}

export const DEFAULT_FLIGHT_SPEED = 3;
export const FLIGHT_SPEED_RANGE = [0.1, 15] as const;
export const isFlightSpeed = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= FLIGHT_SPEED_RANGE[0] && v <= FLIGHT_SPEED_RANGE[1];

export function createProject(now = new Date(), id: string = crypto.randomUUID()): Project {
  const iso = now.toISOString();
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    name: '未命名專案',
    ownerId: null,
    createdAt: iso,
    updatedAt: iso,
    droneProfileId: DEFAULT_PROFILE_ID,
    dateTime: iso,
    lastView: null,
    shots: [],
    flightSpeed: DEFAULT_FLIGHT_SPEED,
  };
}

export function newShot(view: ViewState, altAgl: number | null, thumbnail?: string): Shot {
  return { ...view, id: crypto.randomUUID(), altAgl, action: 'photo', holdSec: 2, ...(thumbnail ? { thumbnail } : {}) };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isIsoDate = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));

export function parseGeoPosition(raw: unknown): GeoPosition | null {
  if (!isObj(raw) || !isNum(raw.lat) || Math.abs(raw.lat) > 90 || !isNum(raw.lon) || Math.abs(raw.lon) > 180 || !isNum(raw.height)) return null;
  return { lat: raw.lat, lon: raw.lon, height: raw.height };
}

export function parseViewState(raw: unknown): ViewState | null {
  if (!isObj(raw)) return null;
  const { lat, lon, height, heading, pitch, time, profileId, lensIndex, aspect } = raw;
  if (!isNum(lat) || lat < -90 || lat > 90) return null;
  if (!isNum(lon) || lon < -180 || lon > 180) return null;
  if (!isNum(height) || !isNum(heading) || !isNum(pitch)) return null;
  if (!isIsoDate(time) || !isStr(profileId)) return null;
  if (!isNum(lensIndex) || !Number.isInteger(lensIndex) || lensIndex < 0) return null;
  if (aspect !== '16:9' && aspect !== '4:3') return null;
  return { lat, lon, height, heading, pitch, time, profileId, lensIndex, aspect };
}

function parseShot(raw: unknown): Shot | null {
  const view = parseViewState(raw);
  if (!view || !isObj(raw)) return null;
  const { id, altAgl, action, holdSec, thumbnail } = raw;
  const target = raw.target == null ? raw.target : parseGeoPosition(raw.target);
  if (raw.target != null && !target) return null;
  const agl = altAgl === null ? null : isNum(altAgl) ? altAgl : undefined;
  if (!isStr(id) || agl === undefined) return null;
  if (!SHOT_ACTIONS.includes(action as ShotAction)) return null;
  if (!isNum(holdSec) || holdSec < 0) return null;
  if (thumbnail !== undefined && !isStr(thumbnail)) return null;
  return { ...view, id, altAgl: agl, action: action as ShotAction, holdSec, ...(raw.target !== undefined ? { target: target as GeoPosition | null } : {}), ...(isStr(thumbnail) ? { thumbnail } : {}) };
}

export function parseProject(raw: unknown): Project | null {
  if (!isObj(raw) || raw.schemaVersion !== SCHEMA_VERSION) return null;
  const { id, name, ownerId, createdAt, updatedAt, droneProfileId, dateTime, lastView, shots } = raw;
  const takeoff = raw.takeoff == null ? raw.takeoff : parseGeoPosition(raw.takeoff);
  if (raw.takeoff != null && !takeoff) return null;
  const owner = ownerId === null ? null : isStr(ownerId) ? ownerId : undefined;
  if (!isStr(id) || !isStr(name) || !isStr(droneProfileId) || owner === undefined) return null;
  if (!isIsoDate(createdAt) || !isIsoDate(updatedAt) || !isIsoDate(dateTime)) return null;
  if (!Array.isArray(shots)) return null;
  return {
    id,
    schemaVersion: SCHEMA_VERSION,
    name,
    ownerId: owner,
    createdAt,
    updatedAt,
    droneProfileId,
    dateTime,
    lastView: lastView == null ? null : parseViewState(lastView),
    shots: shots.map(parseShot).filter((s): s is Shot => s !== null),
    // Optional field added after schema 1; older projects fall back to the former export default.
    flightSpeed: isFlightSpeed(raw.flightSpeed) ? raw.flightSpeed : DEFAULT_FLIGHT_SPEED,
    ...(raw.takeoff !== undefined ? { takeoff: takeoff as GeoPosition | null } : {}),
  };
}
