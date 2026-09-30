import { describe, expect, it } from 'vitest';
import { formatMinutes, phaseGradient } from '../../src/ui/phases';

describe('phases UI helpers', () => {
  it('formats minutes as HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(304)).toBe('05:04');
    expect(formatMinutes(1439)).toBe('23:59');
  });

  it('builds a hard-stop CSS gradient', () => {
    expect(
      phaseGradient([
        { startMin: 0, endMin: 300, phase: 'night' },
        { startMin: 300, endMin: 1440, phase: 'day' },
      ]),
    ).toBe('linear-gradient(to right, #1b2238 0.00%, #1b2238 20.83%, #8fd3ff 20.83%, #8fd3ff 100.00%)');
  });
});
