import { describe, expect, it } from 'vitest';
import { creditBarRect, fitAspect, stageRect } from '../../src/ui/layout';

describe('layout', () => {
  it('fits by width when there is spare height', () => {
    expect(fitAspect(1920, 1200, 16 / 9)).toEqual({ width: 1920, height: 1080, left: 0, top: 60 });
    expect(fitAspect(1000, 1000, 4 / 3)).toEqual({ width: 1000, height: 750, left: 0, top: 125 });
  });

  it('fits by height when the area is too wide', () => {
    expect(fitAspect(800, 300, 16 / 9)).toEqual({ width: 533, height: 300, left: 134, top: 0 });
  });

  it('reserves the top bar, the credit bar and the bottom dock', () => {
    // 1200 - 52 top - 150 dock - 28 credits = 970 px of height for the view.
    expect(stageRect(1920, 1200, 16 / 9)).toEqual({ width: 1724, height: 970, left: 98, top: 52 });
  });

  it('places the credit bar directly under the view, never over the dock', () => {
    const stage = stageRect(1920, 1200, 16 / 9);
    const bar = creditBarRect(stage);
    expect(bar).toEqual({ left: 98, top: 52 + 970, width: 1724, height: 28 });
    expect(bar.top + bar.height).toBeLessThanOrEqual(1200 - 150);
  });
});
