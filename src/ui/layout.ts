export interface Rect {
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Space reserved for the top bar and the bottom dock (filmstrip + time panel). */
export const CHROME = { top: 52, bottom: 150 } as const;
/** Map/data attribution strip kept directly under the 3D view (required credits, outside the picture). */
export const CREDIT_BAR_HEIGHT = 28;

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

export function stageRect(windowW: number, windowH: number, aspect: number): Rect {
  const availH = Math.max(windowH - CHROME.top - CHROME.bottom - CREDIT_BAR_HEIGHT, 100);
  const r = fitAspect(windowW, availH, aspect);
  return { ...r, top: r.top + CHROME.top };
}

export function creditBarRect(stage: Rect): Rect {
  return { left: stage.left, top: stage.top + stage.height, width: stage.width, height: CREDIT_BAR_HEIGHT };
}
