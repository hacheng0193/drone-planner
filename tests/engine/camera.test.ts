import { describe, expect, it } from 'vitest';
import { aspectRatio, sensorHorizontalFovRad, verticalFovRad } from '../../src/engine/camera';

const toDeg = (r: number) => (r * 180) / Math.PI;

describe('camera FOV', () => {
  it('24mm equivalent on a 4:3 sensor gives ~71.6° horizontal FOV', () => {
    expect(toDeg(sensorHorizontalFovRad(24))).toBeCloseTo(71.6, 0);
  });

  it('70mm equivalent is much narrower (~27.8°)', () => {
    expect(toDeg(sensorHorizontalFovRad(70))).toBeCloseTo(27.8, 0);
  });

  it('derives vertical FOV from output aspect', () => {
    const h = sensorHorizontalFovRad(24);
    expect(toDeg(verticalFovRad(h, aspectRatio('16:9')))).toBeCloseTo(44.2, 0);
    expect(toDeg(verticalFovRad(h, aspectRatio('4:3')))).toBeCloseTo(56.8, 0);
  });
});
