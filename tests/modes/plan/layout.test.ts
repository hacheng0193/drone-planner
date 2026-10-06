import { describe, expect, it } from 'vitest';
import { assignPlanViews, planLayout } from '../../../src/modes/plan/layout';

describe('plan layout', () => {
  it('docks the list on desktop and gives the camera the rest, with the corner view bottom-right', () => {
    const r = planLayout(1440, 782);
    expect(r.sidebar).toBe(320);
    expect(r.main).toEqual({ left: 320, top: 0, width: 1120, height: 782 });
    expect(r.pip.width).toBe(320);
    expect(r.pip.height).toBe(180);
    expect(r.pip.left + r.pip.width).toBe(1440 - 12);
    expect(r.pip.top + r.pip.height).toBe(782 - 12);
  });

  it('turns the list into a drawer at 900px and below, with the corner view top-right', () => {
    const r = planLayout(900, 600);
    expect(r.sidebar).toBe(0);
    expect(r.main).toEqual({ left: 0, top: 0, width: 900, height: 600 });
    expect(r.pip.top).toBe(12);
    expect(r.pip.left + r.pip.width).toBe(900 - 12);
    expect(r.pip.width).toBe(200);
  });

  it('keeps the corner view small on short phone landscapes and inside the area', () => {
    const r = planLayout(812, 265);
    expect(r.pip.height).toBeLessThanOrEqual(Math.ceil(265 * 0.45));
    expect(r.pip.width / r.pip.height).toBeCloseTo(16 / 9, 1);
    const tiny = planLayout(320, 200);
    expect(tiny.pip.left).toBeGreaterThanOrEqual(0);
    expect(tiny.pip.top + tiny.pip.height).toBeLessThanOrEqual(200);
  });

  it('swaps which view gets the main slot', () => {
    const r = planLayout(1440, 782);
    expect(assignPlanViews(r, false)).toEqual({ camera: r.main, overview: r.pip });
    expect(assignPlanViews(r, true)).toEqual({ camera: r.pip, overview: r.main });
  });
});
