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
    expect(d).toBeGreaterThan(90);
    expect(d).toBeLessThan(100);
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
    expect(Math.hypot(s.vForward, s.vRight)).toBeLessThanOrEqual(10 + 1e-9);
  });

  it('climbs faster than it descends', () => {
    expect(run(start(), { up: 1 }, 5).height - 100).toBeGreaterThan(20);
    const down = 100 - run(start(), { up: -1 }, 5).height;
    expect(down).toBeGreaterThan(15);
    expect(down).toBeLessThan(20);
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
