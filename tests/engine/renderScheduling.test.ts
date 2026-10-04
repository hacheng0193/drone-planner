import { describe, expect, it } from 'vitest';
import { AdaptiveResolution, GroundSampleGate } from '../../src/engine/renderScheduling';

describe('AdaptiveResolution', () => {
  it('reduces moving resolution after sustained slow frames and recovers when frames are fast', () => {
    const quality = new AdaptiveResolution();
    let now = 0;
    for (let i = 0; i < 40; i++) quality.update(now += 32, 32, true);
    expect(quality.scale).toBeLessThan(1);
    for (let i = 0; i < 150; i++) quality.update(now += 16, 16, true);
    expect(quality.scale).toBe(1);
  });

  it('ignores an isolated long frame and restores full resolution after movement stops', () => {
    const quality = new AdaptiveResolution();
    let now = 0;
    quality.update(now += 1000, 1000, true);
    for (let i = 0; i < 20; i++) quality.update(now += 16, 16, true);
    expect(quality.scale).toBe(1);
    for (let i = 0; i < 40; i++) quality.update(now += 32, 32, true);
    expect(quality.scale).toBeLessThan(1);
    quality.update(now += 100, 100, false);
    expect(quality.scale).toBeLessThan(1);
    quality.update(now += 350, 350, false);
    expect(quality.scale).toBe(1);
  });
});

describe('GroundSampleGate', () => {
  it('reuses settled ground at a fixed position and samples movement promptly', () => {
    const gate = new GroundSampleGate();
    expect(gate.shouldSample(0, 121.5, 25, true, true)).toBe(true);
    expect(gate.shouldSample(100, 121.5, 25, true, true)).toBe(false);
    expect(gate.shouldSample(100, 121.5001, 25, true, true)).toBe(true);
    expect(gate.shouldSample(200, 121.5001, 25, true, true)).toBe(false);
    expect(gate.shouldSample(1100, 121.5001, 25, true, true)).toBe(true);
  });

  it('rechecks during tile refinement and immediately after the view settles', () => {
    const gate = new GroundSampleGate();
    expect(gate.shouldSample(0, 121.5, 25, false, true)).toBe(true);
    expect(gate.shouldSample(100, 121.5, 25, false, true)).toBe(true);
    expect(gate.shouldSample(101, 121.5, 25, true, true)).toBe(true);
    expect(gate.shouldSample(201, 121.5, 25, true, true)).toBe(false);
  });

  it('keeps checking while ground is unknown', () => {
    const gate = new GroundSampleGate();
    expect(gate.shouldSample(0, 121.5, 25, true, false)).toBe(true);
    expect(gate.shouldSample(100, 121.5, 25, true, false)).toBe(true);
  });
});
