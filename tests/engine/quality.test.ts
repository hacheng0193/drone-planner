import { describe, expect, it } from 'vitest';
import { isQuality, qualitySettings, readQuality, writeQuality, QUALITY_KEY } from '../../src/engine/quality';

describe('qualitySettings', () => {
  it('renders one buffer pixel per CSS pixel on standard, whatever the screen', () => {
    expect(qualitySettings('standard', 1).resolutionScale).toBe(1);
    expect(qualitySettings('standard', 2).resolutionScale).toBe(0.5);
    expect(qualitySettings('standard', 3).resolutionScale).toBeCloseTo(1 / 3);
  });

  it('uses the full density of a 2× screen on high, and caps a 3× one at 2×', () => {
    expect(qualitySettings('high', 2).resolutionScale).toBe(1);
    expect(qualitySettings('high', 3).resolutionScale).toBeCloseTo(2 / 3);
  });

  it('asks for finer tiles at each step up', () => {
    const [s, h, u] = (['standard', 'high', 'ultra'] as const).map((q) => qualitySettings(q, 1).screenSpaceError);
    expect(h).toBeLessThan(s);
    expect(u).toBeLessThan(h);
  });

  it('scales the tile error with the buffer density, so detail per CSS pixel holds', () => {
    expect(qualitySettings('high', 2).screenSpaceError).toBe(2 * qualitySettings('high', 1).screenSpaceError);
  });

  it('lets a dense buffer shrink further while moving than a 1× one', () => {
    expect(qualitySettings('high', 2).minAdaptiveScale).toBe(0.5);
    expect(qualitySettings('high', 1).minAdaptiveScale).toBe(0.7);
  });

  it('treats a missing or broken pixel ratio as 1', () => {
    expect(qualitySettings('high', 0)).toEqual(qualitySettings('high', 1));
    expect(qualitySettings('high', Number.NaN)).toEqual(qualitySettings('high', 1));
  });
});

describe('quality preference', () => {
  it('round-trips through storage and ignores unknown values', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(readQuality(storage, 'high')).toBe('high');
    writeQuality(storage, 'ultra');
    expect(readQuality(storage, 'high')).toBe('ultra');
    data.set(QUALITY_KEY, 'cinema');
    expect(readQuality(storage, 'standard')).toBe('standard');
    expect(isQuality('ultra')).toBe(true);
    expect(isQuality(null)).toBe(false);
  });

  it('falls back when storage is blocked', () => {
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readQuality(blocked, 'high')).toBe('high');
    expect(() => writeQuality(blocked, 'ultra')).not.toThrow();
  });
});
