import { describe, expect, it } from 'vitest';
import { frameGlobe, resolveGlobe } from '../../src/vendor/thinking-orbs/globe';

describe('thinking-orbs globe', () => {
  it('resolves the shipped tunings: fewer, larger dots as the orb gets smaller', () => {
    const big = resolveGlobe(64).opts;
    const small = resolveGlobe(20).opts;
    // 17 × 44 scaled by √0.42 per side, as the library's own scaler does.
    expect(big.latRings).toBe(11);
    expect(big.lonDensity).toBe(29);
    expect(small.latRings).toBeLessThan(big.latRings);
    expect(small.rBase).toBeGreaterThan(big.rBase);
    expect(resolveGlobe(20).speed).toBeGreaterThan(resolveGlobe(64).speed);
  });

  it('draws a z-sorted field of dots inside the canvas', () => {
    for (const size of [64, 32, 20] as const) {
      const dots = frameGlobe(size, 3.7, resolveGlobe(size).opts);
      expect(dots.length).toBeGreaterThan(10);
      for (let i = 1; i < dots.length; i++) expect(dots[i].z).toBeGreaterThanOrEqual(dots[i - 1].z);
      for (const d of dots) {
        expect(d.x).toBeGreaterThanOrEqual(0);
        expect(d.x).toBeLessThanOrEqual(size);
        expect(d.y).toBeGreaterThanOrEqual(0);
        expect(d.y).toBeLessThanOrEqual(size);
        expect(d.r).toBeGreaterThanOrEqual(0.3);
        expect(d.a).toBeGreaterThan(0);
      }
    }
  });

  it('is a pure function of time and moves between frames', () => {
    const { opts } = resolveGlobe(32);
    expect(frameGlobe(32, 1.25, opts)).toEqual(frameGlobe(32, 1.25, opts));
    expect(frameGlobe(32, 1.25, opts)).not.toEqual(frameGlobe(32, 1.3, opts));
  });

  it('swells the dots the scan line is passing over', () => {
    const { opts } = resolveGlobe(64);
    // The line spends part of each turn behind the globe, so look across a whole sweep.
    const frames = Array.from({ length: 60 }, (_, i) => frameGlobe(64, i * 0.1, opts)).flat();
    const scanned = frames.filter((d) => (d.a ?? 1) > 0.9);
    const rest = frames.filter((d) => (d.a ?? 1) < 0.5 && d.z > 0.3);
    expect(scanned.length).toBeGreaterThan(0);
    expect(rest.length).toBeGreaterThan(0);
    const mean = (list: typeof frames) => list.reduce((sum, d) => sum + d.r, 0) / list.length;
    expect(mean(scanned)).toBeGreaterThan(mean(rest));
  });
});
