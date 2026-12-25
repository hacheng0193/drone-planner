export interface Rect {
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Space reserved for the top bar and the bottom dock (filmstrip + time panel). */
export const CHROME = { top: 52, bottom: 150 } as const;
/** The time bar alone: what the dock keeps showing once the row of saved shots is closed. */
export const TIME_BAR = 66;
/** A hidden dock (phones) gives its entire height back to the flight view. */
export const COLLAPSED_BOTTOM = 0;

/** Largest rect of the given aspect that fits, centered. */
export function fitAspect(availW: number, availH: number, aspect: number): Rect {
  let width = availW;
  let height = availW / aspect;
  if (height > availH) {
    height = availH;
    width = availH * aspect;
  }
  const w = Math.round(width);
  const h = Math.round(height);
  return { width: w, height: h, left: Math.round((availW - w) / 2), top: Math.round((availH - h) / 2) };
}

export function stageRect(windowW: number, windowH: number, aspect: number, bottom: number = CHROME.bottom, top: number = CHROME.top): Rect {
  const availH = Math.max(windowH - top - bottom, 1);
  const r = fitAspect(windowW, availH, aspect);
  return { ...r, top: r.top + top };
}
