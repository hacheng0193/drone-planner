import { describe, expect, it } from 'vitest';
import { initialDrone } from '../../../src/engine/drone';
import { offsetLonLat } from '../../../src/engine/geo';
import { compassPoint, hudModel, nextStatsMode, splitStat, type HudInput } from '../../../src/modes/explore/hud';

const base = (): HudInput => ({
  drone: initialDrone(121.5645, 25.0339, 130),
  takeoff: { lon: 121.5645, lat: 25.0339, groundHeight: 10 },
  ground: 10,
  sun: { azimuthDeg: 90, altitudeDeg: 30 },
  maxAgl: 120,
  speedMode: 'normal',
});

describe('hudModel', () => {
  it('shows height above takeoff and above ground', () => {
    const m = hudModel(base());
    expect(m.heightText).toBe('H 120 m');
    expect(m.aglText).toBe('AGL 120 m');
    expect(m.overLimit).toBe(false);
    expect(m.modeText).toBe('N 一般');
  });

  it('warns above the limit', () => {
    const i = base();
    i.drone = { ...i.drone, height: 131 };
    expect(hudModel(i).overLimit).toBe(true);
  });

  it('shows -- when ground is unknown and falls back to H for the limit', () => {
    const i = base();
    i.drone = { ...i.drone, height: 131 };
    i.ground = undefined;
    const m = hudModel(i);
    expect(m.aglText).toBe('AGL --');
    expect(m.overLimit).toBe(true);

    i.takeoff = { ...i.takeoff, groundHeight: null };
    const unknown = hudModel(i);
    expect(unknown.heightText).toBe('H --');
    expect(unknown.overLimit).toBe(false);
  });

  it('formats distance from takeoff', () => {
    const i = base();
    const far = offsetLonLat(121.5645, 25.0339, 0, 1500);
    i.drone = { ...i.drone, ...far };
    expect(hudModel(i).distanceText).toBe('D 1.50 km');
    const near = offsetLonLat(121.5645, 25.0339, 250, 0);
    i.drone = { ...i.drone, ...near };
    expect(hudModel(i).distanceText).toBe('D 250 m');
  });

  it('gives the sun direction relative to the camera heading', () => {
    const i = base();
    i.drone = { ...i.drone, heading: 350 };
    i.sun = { azimuthDeg: 10, altitudeDeg: -1 };
    expect(hudModel(i).sunRelativeDeg).toBeCloseTo(20, 9);
    expect(hudModel(i).sunBelowHorizon).toBe(true);
    i.drone = { ...i.drone, heading: 10 };
    i.sun = { azimuthDeg: 350, altitudeDeg: 10 };
    expect(hudModel(i).sunRelativeDeg).toBeCloseTo(-20, 9);
  });
});

describe('hudModel speeds', () => {
  it('shows horizontal and signed vertical speed like DJI Fly', () => {
    const i = base();
    i.drone = { ...i.drone, vForward: 9, vRight: 12, vUp: 2.34 };
    const m = hudModel(i);
    expect(m.speedText).toBe('H.S 15.0 m/s');
    expect(m.verticalSpeedText).toBe('V.S ↑2.3 m/s');
    i.drone = { ...i.drone, vUp: -1.56 };
    expect(hudModel(i).verticalSpeedText).toBe('V.S ↓1.6 m/s');
    i.drone = { ...i.drone, vUp: 0.02 };
    expect(hudModel(i).verticalSpeedText).toBe('V.S 0.0 m/s');
  });
});

describe('nextStatsMode', () => {
  it('cycles full → compact → hidden → full', () => {
    expect(nextStatsMode('full')).toBe('compact');
    expect(nextStatsMode('compact')).toBe('hidden');
    expect(nextStatsMode('hidden')).toBe('full');
  });
});

describe('flight instruments', () => {
  it('names the heading on the tape', () => {
    const i = base();
    i.drone = { ...i.drone, heading: 248 };
    expect(hudModel(i).headingText).toBe('248° WSW');
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(359)).toBe('N');
    expect(compassPoint(-90)).toBe('W');
    expect(compassPoint(45)).toBe('NE');
  });

  it('hides the home marker at the takeoff point and aims it once away', () => {
    const i = base();
    expect(hudModel(i).homeRelativeDeg).toBeNull();
    // 200 m north of home, nose to the east: home is behind and to the right.
    const away = offsetLonLat(i.takeoff.lon, i.takeoff.lat, 0, 200);
    i.drone = { ...i.drone, ...away, heading: 90 };
    expect(hudModel(i).homeRelativeDeg).toBeCloseTo(90, 0);
  });

  it('places the gimbal knob within its range, level above straight down', () => {
    const i = base();
    i.gimbalRange = [-90, 60];
    i.drone = { ...i.drone, gimbalPitch: -90 };
    const down = hudModel(i);
    expect(down.gimbalFraction).toBe(0);
    expect(down.gimbalLevelFraction).toBeCloseTo(0.6);
    i.drone = { ...i.drone, gimbalPitch: 60 };
    expect(hudModel(i).gimbalFraction).toBe(1);
  });

  it('reports the light the lens is working in', () => {
    const i = base();
    i.sun = { azimuthDeg: 90, altitudeDeg: 2 };
    expect(hudModel(i).phase).toBe('golden');
    i.sun = { azimuthDeg: 90, altitudeDeg: -20 };
    expect(hudModel(i).phase).toBe('night');
  });

  it('splits a readout into its label and value', () => {
    expect(splitStat('H 120 m')).toEqual({ label: 'H', value: '120 m' });
    expect(splitStat('AGL --')).toEqual({ label: 'AGL', value: '--' });
    expect(splitStat('--')).toEqual({ label: '--', value: '' });
  });
});
