import { describe, expect, it } from 'vitest';
import { lookForSun } from '../../src/engine/look';

describe('lookForSun', () => {
  it('leaves a midday frame essentially ungraded', () => {
    const noon = lookForSun(60);
    expect(noon.exposure).toBe(1);
    expect(noon.tint).toEqual([1, 1, 1]);
    expect(noon.sky).toEqual([1, 1, 1]);
  });

  it('warms low sun and cools the night', () => {
    const golden = lookForSun(3);
    expect(golden.tint[0]).toBeGreaterThan(golden.tint[2]);
    expect(golden.relight).toBeGreaterThan(lookForSun(40).relight);
    const night = lookForSun(-30);
    expect(night.tint[2]).toBeGreaterThan(night.tint[0]);
    expect(night.relight).toBe(0);
  });

  it('darkens steadily as the sun sets, without ever going black', () => {
    const alts = [30, 12, 4, 0, -4, -9, -18, -40];
    const exposures = alts.map((a) => lookForSun(a).exposure);
    for (let i = 1; i < exposures.length; i++) expect(exposures[i]).toBeLessThanOrEqual(exposures[i - 1]);
    expect(exposures[exposures.length - 1]).toBeGreaterThanOrEqual(0.25);
  });

  it('changes smoothly across a keyframe', () => {
    const before = lookForSun(3.99);
    const after = lookForSun(4.01);
    expect(Math.abs(before.exposure - after.exposure)).toBeLessThan(0.01);
    expect(Math.abs(before.hazeMax - after.hazeMax)).toBeLessThan(0.01);
  });

  it('clamps outside the keyframes and survives a bad altitude', () => {
    expect(lookForSun(90)).toEqual(lookForSun(30));
    expect(lookForSun(-90)).toEqual(lookForSun(-18));
    expect(lookForSun(Number.NaN)).toEqual(lookForSun(-18));
  });

  it('keeps the city lights off by day and brings them up through dusk', () => {
    for (const alt of [4, 12, 30, 60]) expect(lookForSun(alt).lights).toBe(0);
    expect(lookForSun(-9).lights).toBe(1);
    expect(lookForSun(-40).lights).toBe(1);
    let previous = 0;
    for (let alt = 4; alt >= -18; alt -= 0.5) {
      const { lights } = lookForSun(alt);
      expect(lights).toBeGreaterThanOrEqual(previous);
      previous = lights;
    }
    // Already on in the blue hour, when the sky still has colour: the classic night-shot window.
    expect(lookForSun(-5).lights).toBeGreaterThan(0.5);
  });

  it('gives the night the warm grey haze of a lit city, not a blue one', () => {
    const [r, , b] = lookForSun(-30).haze;
    expect(r).toBeGreaterThan(b);
    expect(Math.max(...lookForSun(-30).haze)).toBeLessThan(0.15);
  });

  it('blackens the sky for the stars only once the sun is well down', () => {
    for (const alt of [0, 4, 30]) expect(lookForSun(alt).night).toBe(0);
    expect(lookForSun(-5).night).toBeLessThan(0.4);
    expect(lookForSun(-9).night).toBeGreaterThan(0.8);
    expect(lookForSun(-30).night).toBe(1);
  });
});
