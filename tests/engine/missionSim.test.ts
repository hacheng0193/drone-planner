import { describe, expect, it } from 'vitest';
import { Cartesian3 } from 'cesium';
import { buildMission, headingDelta, legDuration, PHOTO_SECONDS, sampleMission } from '../../src/engine/missionSim';
import { newShot, type Shot, type ShotAction } from '../../src/state/project';

const shot = (lat: number, lon: number, height: number, o: Partial<Pick<Shot, 'heading' | 'pitch' | 'holdSec' | 'lensIndex'>> & { action?: ShotAction } = {}): Shot => ({
  ...newShot({ lat, lon, height, heading: 0, pitch: -30, time: '2026-10-06T08:00:00Z', profileId: 'mini4pro', lensIndex: 0, aspect: '16:9' }, 50),
  action: 'none', holdSec: 0, ...o,
});
const dist = (a: Shot, b: Shot) => Cartesian3.distance(Cartesian3.fromDegrees(a.lon, a.lat, a.height), Cartesian3.fromDegrees(b.lon, b.lat, b.height));

describe('mission simulation', () => {
  it('uses trapezoidal legs when the cruise speed is reached and triangular ones otherwise', () => {
    // vmax 3, a 2: ramps cover 4.5 m together.
    expect(legDuration(100, 3)).toBeCloseTo(100 / 3 + 1.5);
    expect(legDuration(2, 3)).toBeCloseTo(2);
    expect(legDuration(0, 3)).toBe(0);
  });

  it('adds legs, photo actions and hovers to the total duration and records arrivals', () => {
    const a = shot(25, 121, 100, { action: 'photo', holdSec: 2 }), b = shot(25.001, 121, 100, { holdSec: 3 });
    const m = buildMission([a, b], null, 5);
    const leg = legDuration(dist(a, b), 5);
    expect(m.arrivals[0]).toBe(0);
    expect(m.arrivals[1]).toBeCloseTo(PHOTO_SECONDS + 2 + leg);
    expect(m.duration).toBeCloseTo(PHOTO_SECONDS + 2 + leg + 3);
    expect(m.approachEnd).toBe(0);
  });

  it('interpolates position, heading and gimbal halfway through a leg', () => {
    const a = shot(25, 121, 100, { heading: 0, pitch: -40 }), b = shot(25.01, 121, 200, { heading: 90, pitch: -20 });
    const m = buildMission([a, b], null, 4);
    const mid = sampleMission(m, (m.arrivals[0] + m.arrivals[1]) / 2);
    expect(mid.phase).toBe('fly');
    expect(mid.index).toBe(1);
    expect(mid.lat).toBeCloseTo(25.005, 4);
    expect(mid.height).toBeCloseTo(150, 0);
    expect(mid.heading).toBeCloseTo(45, 1);
    expect(mid.pitch).toBeCloseTo(-30, 1);
    expect(mid.speed).toBeCloseTo(4);
  });

  it('turns the short way round', () => {
    expect(headingDelta(350, 10)).toBe(20);
    expect(headingDelta(10, 350)).toBe(-20);
    const m = buildMission([shot(25, 121, 100, { heading: 350 }), shot(25.01, 121, 100, { heading: 10 })], null, 5);
    expect(sampleMission(m, m.duration / 2).heading).toBeCloseTo(0, 1);
  });

  it('tracks recording between video start and stop', () => {
    const shots = [shot(25, 121, 100, { action: 'videoStart', holdSec: 1 }), shot(25.001, 121, 100, { action: 'videoStop', holdSec: 1 }), shot(25.002, 121, 100)];
    const m = buildMission(shots, null, 5);
    expect(sampleMission(m, 0.5).recording).toBe(true);
    expect(sampleMission(m, (m.arrivals[0] + m.arrivals[1]) / 2).recording).toBe(true);
    expect(sampleMission(m, m.arrivals[1] + 0.5).recording).toBe(false);
    expect(sampleMission(m, (m.arrivals[1] + m.arrivals[2]) / 2).recording).toBe(false);
  });

  it('climbs vertically from the take-off point and then flies straight to waypoint 1', () => {
    const a = shot(25.001, 121, 150);
    const m = buildMission([a], { lat: 25, lon: 121, height: 50 }, 5);
    const climb = legDuration(100, 5);
    expect(m.approachEnd).toBeCloseTo(m.arrivals[0]);
    const s = sampleMission(m, climb / 2);
    expect(s.phase).toBe('approach');
    expect(s.lat).toBeCloseTo(25, 6);
    expect(s.height).toBeCloseTo(100, 0);
    const level = sampleMission(m, climb + (m.approachEnd - climb) / 2);
    expect(level.height).toBeCloseTo(150, 0);
    expect(level.lat).toBeCloseTo(25.0005, 5);
  });

  it('turns in place between waypoints at the same position', () => {
    const m = buildMission([shot(25, 121, 100, { heading: 0 }), shot(25, 121, 100, { heading: 180 })], null, 5);
    expect(m.duration).toBeCloseTo(2);
    const s = sampleMission(m, 1);
    expect(s.heading).toBeCloseTo(90);
    expect(Number.isFinite(s.lat)).toBe(true);
  });

  it('clamps time to the mission and handles a single waypoint without holds', () => {
    const a = shot(25, 121, 100, { heading: 30 }), b = shot(25.001, 121, 100, { heading: 60 });
    const m = buildMission([a, b], null, 5);
    expect(sampleMission(m, -10).heading).toBeCloseTo(30);
    expect(sampleMission(m, m.duration + 10)).toMatchObject({ heading: 60, index: 1, speed: 0 });
    const single = buildMission([a], null, 5);
    expect(single.duration).toBe(0);
    expect(sampleMission(single, 0)).toMatchObject({ lat: 25, heading: 30, index: 0, phase: 'hover' });
  });

  it('switches to the waypoint lens on arrival and rejects empty missions', () => {
    const m = buildMission([shot(25, 121, 100, { lensIndex: 0 }), shot(25.001, 121, 100, { lensIndex: 2, holdSec: 2 })], null, 5);
    expect(sampleMission(m, m.arrivals[1] / 2).lensIndex).toBe(0);
    expect(sampleMission(m, m.arrivals[1] + 1).lensIndex).toBe(2);
    expect(() => buildMission([], null, 5)).toThrow();
  });
});
