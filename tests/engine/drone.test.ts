import { describe, expect, it } from 'vitest';
import {
  adjustGimbal,
  clampToGround,
  initialDrone,
  nextSpeedMode,
  NO_INPUT,
  stepDrone,
  type ControlInput,
  type DroneState,
  type SpeedMode,
} from '../../src/engine/drone';
import { horizontalDistance } from '../../src/engine/geo';

const RANGE = [-90, 60] as const;
const start = () => initialDrone(121.5645, 25.0339, 100);

function run(s: DroneState, input: Partial<ControlInput>, seconds: number, mode: SpeedMode = 'normal'): DroneState {
  const full = { ...NO_INPUT, ...input };
  for (let t = 0; t < seconds; t += 0.1) s = stepDrone(s, full, 0.1, mode, RANGE);
  return s;
}

describe('drone physics', () => {
  it('stays put with no input', () => {
    const s = run(start(), {}, 5);
    expect(s.lat).toBeCloseTo(25.0339, 9);
    expect(s.lon).toBeCloseTo(121.5645, 9);
    expect(s.height).toBe(100);
  });

  it('flies north when heading 0 and pushing forward', () => {
    const s0 = start();
    const s = run(s0, { forward: 1 }, 10);
    const d = horizontalDistance(s0, s);
    // Normal mode tops out at 15 m/s.
    expect(d).toBeGreaterThan(135);
    expect(d).toBeLessThan(150);
    expect(s.lat).toBeGreaterThan(s0.lat);
    expect(s.lon).toBeCloseTo(s0.lon, 9);
  });

  it('flies east when heading 90 and pushing forward, or heading 0 and pushing right', () => {
    const facingEast = run(initialDrone(121.5645, 25.0339, 100, 90), { forward: 1 }, 5);
    expect(facingEast.lon).toBeGreaterThan(121.5645);
    expect(facingEast.lat).toBeCloseTo(25.0339, 9);
    const strafe = run(start(), { right: 1 }, 5);
    expect(strafe.lon).toBeGreaterThan(121.5645);
    expect(strafe.lat).toBeCloseTo(25.0339, 9);
  });

  it('caps diagonal speed at the horizontal limit', () => {
    const s = run(start(), { forward: 1, right: 1 }, 10);
    expect(Math.hypot(s.vForward, s.vRight)).toBeLessThanOrEqual(15 + 1e-9);
  });

  it('climbs faster than it descends', () => {
    expect(run(start(), { up: 1 }, 5).height - 100).toBeGreaterThan(27);
    const down = 100 - run(start(), { up: -1 }, 5).height;
    expect(down).toBeGreaterThan(20);
    expect(down).toBeLessThan(25);
  });

  it('clamps gimbal to the profile range', () => {
    expect(run(start(), { gimbal: -1 }, 5).gimbalPitch).toBe(-90);
    expect(run(start(), { gimbal: 1 }, 5).gimbalPitch).toBe(60);
    expect(adjustGimbal(start(), -200, RANGE).gimbalPitch).toBe(-90);
  });

  it('keeps heading in [0, 360) while yawing', () => {
    const s = run(initialDrone(121.5645, 25.0339, 100, 350), { yaw: 1 }, 3);
    expect(s.heading).toBeGreaterThanOrEqual(0);
    expect(s.heading).toBeLessThan(360);
    expect(s.heading).not.toBe(350);
  });

  it('truncates huge frame gaps (background tab) instead of teleporting', () => {
    const s0 = start();
    const s = stepDrone(s0, { ...NO_INPUT, forward: 1 }, 5, 'sport', RANGE);
    expect(horizontalDistance(s0, s)).toBeLessThan(1);
  });

  it('clamps to ground only when ground height is known', () => {
    expect(clampToGround(10, 12)).toBe(12.5);
    expect(clampToGround(20, 12)).toBe(20);
    expect(clampToGround(10, undefined)).toBe(10);
  });

  it('cycles speed modes', () => {
    expect(nextSpeedMode('cine')).toBe('normal');
    expect(nextSpeedMode('normal')).toBe('sport');
    expect(nextSpeedMode('sport')).toBe('cine');
  });
});

import { isSafeSpot, resolveGround, settleSpawn } from '../../src/engine/drone';

describe('ground interaction', () => {
  const safe = { lon: 121.5, lat: 25.0 };

  it('blocks flying into a building instead of popping onto its roof', () => {
    const s = { ...initialDrone(121.5001, 25.0, 30), vForward: 10, vRight: 2 };
    const r = resolveGround(s, 230, safe);
    expect(r.height).toBe(30);
    expect([r.lon, r.lat]).toEqual([safe.lon, safe.lat]);
    expect([r.vForward, r.vRight]).toEqual([0, 0]);
  });

  it('follows small ground rises and leaves unknown ground alone', () => {
    const s = initialDrone(121.5001, 25.0, 30);
    expect(resolveGround(s, 31, safe).height).toBe(31.5);
    expect(resolveGround(s, 10, safe)).toEqual(s);
    expect(resolveGround(s, undefined, safe)).toEqual(s);
  });

  it('only treats known, reachable ground as a safe spot', () => {
    const s = initialDrone(121.5, 25.0, 30);
    expect(isSafeSpot(s, 10)).toBe(true);
    expect(isSafeSpot(s, 200)).toBe(false);
    expect(isSafeSpot(s, undefined)).toBe(false);
  });

  it('settles a pending spawn at ground + AGL once ground is known', () => {
    const s = initialDrone(121.5, 25.0, 9000);
    expect(settleSpawn(s, undefined, 30)).toEqual({ state: s, pendingAgl: 30 });
    const r = settleSpawn(s, 3950, 30);
    expect(r.state.height).toBe(3980);
    expect(r.pendingAgl).toBeNull();
    expect(settleSpawn(s, 3950, null).state).toBe(s);
  });
});

import { pickGroundHeight } from '../../src/engine/drone';

describe('pickGroundHeight', () => {
  it('rejects implausible samples (Cesium occasionally returns -36 km)', () => {
    expect(pickGroundHeight(-36709.3, 16.4)).toBe(16.4);
    expect(pickGroundHeight(-36709.3, undefined)).toBeUndefined();
    expect(pickGroundHeight(12000, undefined)).toBeUndefined();
  });

  it('takes the highest plausible surface (building roof over terrain)', () => {
    expect(pickGroundHeight(97.3, 26.3)).toBe(97.3);
    expect(pickGroundHeight(undefined, 26.3)).toBe(26.3);
    expect(pickGroundHeight(undefined, undefined)).toBeUndefined();
  });
});

import { advanceDrone } from '../../src/engine/drone';

describe('advanceDrone (low frame rate)', () => {
  it('keeps real-time speed at 5 fps by sub-stepping', () => {
    let fast = start();
    for (let i = 0; i < 100; i++) fast = advanceDrone(fast, { ...NO_INPUT, forward: 1 }, 0.02, 'normal', RANGE);
    let slow = start();
    for (let i = 0; i < 10; i++) slow = advanceDrone(slow, { ...NO_INPUT, forward: 1 }, 0.2, 'normal', RANGE);
    const dFast = horizontalDistance(start(), fast);
    const dSlow = horizontalDistance(start(), slow);
    expect(dSlow / dFast).toBeGreaterThan(0.9);
  });

  it('still caps a multi-second gap (background tab) at half a second of flight', () => {
    const s = advanceDrone(start(), { ...NO_INPUT, forward: 1 }, 5, 'sport', RANGE);
    expect(horizontalDistance(start(), s)).toBeLessThan(25 * 0.5);
  });
});

import { trustGround } from '../../src/engine/drone';

describe('trustGround (tiles still loading)', () => {
  it('ignores ground above the drone while coarse tiles are still loading', () => {
    // Seen in the browser: coarse Google tiles put "ground" ~800 m up while the drone hovers at 48 m.
    expect(trustGround(802, 48, false)).toBeUndefined();
  });

  it('trusts plausible ground below the drone even while loading', () => {
    expect(trustGround(20, 48, false)).toBe(20);
  });

  it('trusts everything once the scene has settled (real walls block)', () => {
    expect(trustGround(802, 48, true)).toBe(802);
    expect(trustGround(undefined, 48, true)).toBeUndefined();
  });
});
