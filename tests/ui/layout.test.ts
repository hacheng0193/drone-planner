import { describe, expect, it } from 'vitest';
import { fitAspect, stageRect } from '../../src/ui/layout';

describe('layout', () => {
  it('fits by width when there is spare height', () => {
    expect(fitAspect(1920, 1200, 16 / 9)).toEqual({ width: 1920, height: 1080, left: 0, top: 60 });
    expect(fitAspect(1000, 1000, 4 / 3)).toEqual({ width: 1000, height: 750, left: 0, top: 125 });
  });

  it('fits by height when the area is too wide', () => {
    expect(fitAspect(800, 300, 16 / 9)).toEqual({ width: 533, height: 300, left: 134, top: 0 });
  });

  it('reserves the top bar and bottom dock', () => {
    expect(stageRect(1920, 1200, 16 / 9)).toEqual({ width: 1774, height: 998, left: 73, top: 52 });
  });
});

describe('layout with a collapsed dock', () => {
  it('gives the stage the extra height', () => {
    expect(stageRect(667, 375, 16 / 9, 30)).toEqual({ width: 521, height: 293, left: 73, top: 52 });
  });
});
