import { normalizeDeg360, offsetLonLat } from './geo';

export type SpeedMode = 'cine' | 'normal' | 'sport';

export interface SpeedLimits {
  horizontal: number;
  up: number;
  down: number;
  yawDegPerSec: number;
}

/** Limits in m/s and deg/s, tuned toward Air 3 / Mavic 3 class performance. */
export const SPEED_LIMITS: Record<SpeedMode, SpeedLimits> = {
  cine: { horizontal: 5, up: 3, down: 2, yawDegPerSec: 45 },
  normal: { horizontal: 15, up: 6, down: 5, yawDegPerSec: 90 },
  sport: { horizontal: 25, up: 8, down: 6, yawDegPerSec: 120 },
};

export const SPEED_MODE_LABELS: Record<SpeedMode, string> = { cine: 'C 平穩', normal: 'N 一般', sport: 'S 運動' };

const SPEED_ORDER: SpeedMode[] = ['cine', 'normal', 'sport'];

/** Longest simulated step; bigger frame gaps (e.g. a background tab) are truncated. */
export const MAX_STEP_SECONDS = 0.1;
const RESPONSE_TAU_SECONDS = 0.25;
const GIMBAL_DEG_PER_SEC = 45;

export interface DroneState {
  lon: number;
  lat: number;
  /** WGS84 ellipsoidal height, meters. */
  height: number;
  /** Degrees clockwise from north, [0, 360). */
  heading: number;
  /** Degrees; negative looks down. */
  gimbalPitch: number;
  vForward: number;
  vRight: number;
  vUp: number;
  yawRate: number;
}

/** Each axis in [-1, 1]. */
export interface ControlInput {
  forward: number;
  right: number;
  up: number;
  yaw: number;
  gimbal: number;
}

export const NO_INPUT: ControlInput = { forward: 0, right: 0, up: 0, yaw: 0, gimbal: 0 };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const approach = (current: number, target: number, k: number) => current + (target - current) * k;

export function initialDrone(lon: number, lat: number, height: number, heading = 0, gimbalPitch = -15): DroneState {
  return { lon, lat, height, heading: normalizeDeg360(heading), gimbalPitch, vForward: 0, vRight: 0, vUp: 0, yawRate: 0 };
}

export function stepDrone(
  s: DroneState,
  input: ControlInput,
  dtSeconds: number,
  mode: SpeedMode,
  gimbalRange: readonly [number, number],
): DroneState {
  const dt = clamp(dtSeconds, 0, MAX_STEP_SECONDS);
  const lim = SPEED_LIMITS[mode];
  const k = 1 - Math.exp(-dt / RESPONSE_TAU_SECONDS);

  let vForward = approach(s.vForward, input.forward * lim.horizontal, k);
  let vRight = approach(s.vRight, input.right * lim.horizontal, k);
  const horizontal = Math.hypot(vForward, vRight);
  if (horizontal > lim.horizontal) {
    vForward *= lim.horizontal / horizontal;
    vRight *= lim.horizontal / horizontal;
  }
  const vUp = approach(s.vUp, input.up >= 0 ? input.up * lim.up : input.up * lim.down, k);
  const yawRate = approach(s.yawRate, input.yaw * lim.yawDegPerSec, k);

  const heading = normalizeDeg360(s.heading + yawRate * dt);
  const h = (heading * Math.PI) / 180;
  const east = (vForward * Math.sin(h) + vRight * Math.cos(h)) * dt;
  const north = (vForward * Math.cos(h) - vRight * Math.sin(h)) * dt;
  const pos = offsetLonLat(s.lon, s.lat, east, north);

  return {
    ...pos,
    height: s.height + vUp * dt,
    heading,
    gimbalPitch: clamp(s.gimbalPitch + input.gimbal * GIMBAL_DEG_PER_SEC * dt, gimbalRange[0], gimbalRange[1]),
    vForward,
    vRight,
    vUp,
    yawRate,
  };
}

export function adjustGimbal(s: DroneState, deltaDeg: number, gimbalRange: readonly [number, number]): DroneState {
  return { ...s, gimbalPitch: clamp(s.gimbalPitch + deltaDeg, gimbalRange[0], gimbalRange[1]) };
}

/** Keeps the drone above known ground; unknown ground (tiles not loaded) leaves height untouched. */
export function clampToGround(height: number, groundHeight: number | undefined, minClearance = 0.5): number {
  if (groundHeight === undefined) return height;
  return Math.max(height, groundHeight + minClearance);
}

export function nextSpeedMode(mode: SpeedMode): SpeedMode {
  return SPEED_ORDER[(SPEED_ORDER.indexOf(mode) + 1) % SPEED_ORDER.length];
}

/** A ground rise bigger than this under the drone means we flew into a wall, not over a slope. */
export const MAX_STEP_UP_METERS = 3;

export interface SafeSpot {
  lon: number;
  lat: number;
}

/**
 * Applies the ground sampled under the drone: small rises lift it, a tall obstacle pushes it
 * back to the last spot known to be clear (instead of teleporting onto the roof).
 */
export function resolveGround(s: DroneState, groundHeight: number | undefined, lastSafe: SafeSpot, stepUp = MAX_STEP_UP_METERS): DroneState {
  if (groundHeight === undefined) return s;
  if (groundHeight > s.height + stepUp) return { ...s, lon: lastSafe.lon, lat: lastSafe.lat, vForward: 0, vRight: 0 };
  const height = clampToGround(s.height, groundHeight);
  return height === s.height ? s : { ...s, height, vUp: Math.max(0, s.vUp) };
}

export function isSafeSpot(s: DroneState, groundHeight: number | undefined, stepUp = MAX_STEP_UP_METERS): boolean {
  return groundHeight !== undefined && groundHeight <= s.height + stepUp;
}

/** After a teleport with unknown ground, drops the drone to ground + AGL as soon as ground is known. */
export function settleSpawn(
  s: DroneState,
  groundHeight: number | undefined,
  pendingAgl: number | null,
): { state: DroneState; pendingAgl: number | null } {
  if (pendingAgl === null || groundHeight === undefined) return { state: s, pendingAgl };
  return { state: { ...s, height: groundHeight + pendingAgl, vUp: 0 }, pendingAgl: null };
}

/** Ellipsoidal heights outside this range cannot be real ground (Dead Sea ≈ −430 m, Everest ≈ 8850 m). */
const PLAUSIBLE_GROUND = [-500, 9000] as const;

/** Combines scene and terrain samples, dropping garbage values and preferring the higher (roof) surface. */
export function pickGroundHeight(sceneSample: number | undefined, terrainSample: number | undefined): number | undefined {
  const valid = [sceneSample, terrainSample].filter(
    (h): h is number => h !== undefined && Number.isFinite(h) && h >= PLAUSIBLE_GROUND[0] && h <= PLAUSIBLE_GROUND[1],
  );
  return valid.length > 0 ? Math.max(...valid) : undefined;
}

/** Longest frame gap simulated; anything longer (background tab) is dropped. */
export const MAX_FRAME_SECONDS = 0.5;

/** Advances a whole frame in ≤ MAX_STEP_SECONDS sub-steps so slow machines still fly at real-time speed. */
export function advanceDrone(
  s: DroneState,
  input: ControlInput,
  frameSeconds: number,
  mode: SpeedMode,
  gimbalRange: readonly [number, number],
): DroneState {
  let remaining = Math.min(Math.max(frameSeconds, 0), MAX_FRAME_SECONDS);
  let state = s;
  while (remaining > 1e-6) {
    const dt = Math.min(remaining, MAX_STEP_SECONDS);
    state = stepDrone(state, input, dt, mode, gimbalRange);
    remaining -= dt;
  }
  return state;
}

/**
 * While 3D tiles are still streaming, height samples can come from coarse parent tiles that sit
 * hundreds of metres above the real surface. Treat "ground above the drone" as unknown until the
 * scene settles, so it neither blocks the drone as a wall nor shows a negative AGL.
 */
export function trustGround(
  groundHeight: number | undefined,
  droneHeight: number,
  sceneSettled: boolean,
  stepUp = MAX_STEP_UP_METERS,
): number | undefined {
  if (groundHeight === undefined) return undefined;
  if (!sceneSettled && groundHeight > droneHeight + stepUp) return undefined;
  return groundHeight;
}
