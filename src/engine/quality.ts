import { Cesium3DTileset, type Viewer } from 'cesium';

export type Quality = 'standard' | 'high' | 'ultra';
export const QUALITIES: readonly Quality[] = ['standard', 'high', 'ultra'];
export const QUALITY_KEY = 'dp:quality';

interface Preset {
  /** Most render-buffer pixels per CSS pixel; a 3× phone screen does not need 9× the pixels. */
  maxPixelRatio: number;
  /** Tile detail, as the largest geometric error tolerated per CSS pixel (smaller is finer). */
  screenSpaceError: number;
}

const PRESETS: Record<Quality, Preset> = {
  // One buffer pixel per CSS pixel: light on the GPU and on map data, soft on high-density screens.
  standard: { maxPixelRatio: 1, screenSpaceError: 16 },
  high: { maxPixelRatio: 2, screenSpaceError: 12 },
  ultra: { maxPixelRatio: 2, screenSpaceError: 8 },
};

export interface QualitySettings {
  /** Value for `viewer.resolutionScale` once the viewer renders at the display's own pixel ratio. */
  resolutionScale: number;
  /** `maximumScreenSpaceError` for 3D tilesets, in buffer pixels. */
  screenSpaceError: number;
  /** How far the buffer may shrink while moving on a slow GPU. */
  minAdaptiveScale: number;
}

export function qualitySettings(quality: Quality, devicePixelRatio: number): QualitySettings {
  const preset = PRESETS[quality];
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const pixelRatio = Math.min(dpr, preset.maxPixelRatio);
  return {
    resolutionScale: pixelRatio / dpr,
    // The error is measured in buffer pixels, so a denser buffer tolerates proportionally more.
    screenSpaceError: preset.screenSpaceError * pixelRatio,
    // Never drop below about one buffer pixel per CSS pixel, nor below 70% of an already 1× buffer.
    minAdaptiveScale: Math.max(0.5, Math.min(0.7, 1 / pixelRatio)),
  };
}

export const isQuality = (v: unknown): v is Quality => QUALITIES.includes(v as Quality);

export function readQuality(storage: Pick<Storage, 'getItem'>, fallback: Quality): Quality {
  try {
    const v = storage.getItem(QUALITY_KEY);
    return isQuality(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function writeQuality(storage: Pick<Storage, 'setItem'>, quality: Quality): void {
  try {
    storage.setItem(QUALITY_KEY, quality);
  } catch {
    // Not remembering a display preference is harmless.
  }
}

const baseScales = new WeakMap<Viewer, number>();

/** Renders at the display's pixel density (within the preset's cap) and sets tile detail to match. */
export function applyQuality(viewer: Viewer, quality: Quality, devicePixelRatio: number = window.devicePixelRatio): QualitySettings {
  const settings = qualitySettings(quality, devicePixelRatio);
  viewer.useBrowserRecommendedResolution = false;
  baseScales.set(viewer, settings.resolutionScale);
  viewer.resolutionScale = settings.resolutionScale;
  const { primitives } = viewer.scene;
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives.get(i);
    if (p instanceof Cesium3DTileset) p.maximumScreenSpaceError = settings.screenSpaceError;
  }
  viewer.scene.requestRender();
  return settings;
}

/** Scales the buffer down temporarily (a slow GPU while moving), relative to the chosen quality. */
export function setAdaptiveScale(viewer: Viewer, scale: number): void {
  viewer.resolutionScale = (baseScales.get(viewer) ?? 1) * scale;
}
