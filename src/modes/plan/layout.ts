import type { Rect } from '../../ui/layout';

export interface PlanRects {
  /** Docked sidebar width; 0 when the list is a drawer. */
  sidebar: number;
  /** Large view to the right of the sidebar. */
  main: Rect;
  /** Small corner view: bottom-right on desktop, top-right when the list is a drawer. */
  pip: Rect;
}

export const PLAN_SIDEBAR_WIDTH = 320;
export const PLAN_DRAWER_MAX_WIDTH = 900;
const MARGIN = 12;

/** Rects inside the planning area (below the top bar, above the dock), in that area's coordinates. */
export function planLayout(width: number, height: number): PlanRects {
  const sidebar = width > PLAN_DRAWER_MAX_WIDTH ? PLAN_SIDEBAR_WIDTH : 0;
  const main = { left: sidebar, top: 0, width: Math.max(1, width - sidebar), height: Math.max(1, height) };
  const drawer = sidebar === 0;
  let w = Math.min(drawer ? 200 : 320, main.width * (drawer ? 0.4 : 0.3));
  let h = w * 9 / 16;
  const maxH = main.height * 0.45;
  if (h > maxH) { h = maxH; w = h * 16 / 9; }
  w = Math.round(w); h = Math.round(h);
  const left = main.left + main.width - w - MARGIN;
  const top = drawer ? MARGIN : main.height - h - MARGIN;
  return { sidebar, main, pip: { left, top, width: w, height: h } };
}

/** The camera takes the main slot by default; swapping gives it to the overview instead. */
export function assignPlanViews(r: PlanRects, overviewMain: boolean): { camera: Rect; overview: Rect } {
  return overviewMain ? { camera: r.pip, overview: r.main } : { camera: r.main, overview: r.pip };
}

export const offsetRect = (r: Rect, dx: number, dy: number): Rect => ({ ...r, left: r.left + dx, top: r.top + dy });
