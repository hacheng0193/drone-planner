import {
  Cartesian3,
  Cartographic,
  JulianDate,
  Math as CesiumMath,
  PerspectiveFrustum,
  sampleTerrainMostDetailed,
  ShadowMode,
  Viewer,
} from 'cesium';
import type { DroneState } from './drone';

export function createViewer(container: HTMLElement): Viewer {
  const viewer = new Viewer(container, {
    baseLayer: false,
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    shadows: true,
    terrainShadows: ShadowMode.ENABLED,
  });
  viewer.shadowMap.softShadows = true;
  viewer.shadowMap.size = 2048;
  viewer.shadowMap.maximumDistance = 3000;
  viewer.shadowMap.darkness = 0.4;
  viewer.clock.shouldAnimate = false;
  viewer.scene.postProcessStages.fxaa.enabled = true;
  return viewer;
}

/** Cesium's default SunLight follows the clock, so this drives lighting and shadows. */
export function setSceneTime(viewer: Viewer, instant: Date): void {
  viewer.clock.currentTime = JulianDate.fromDate(instant);
}

export function applyDroneCamera(viewer: Viewer, s: DroneState, hfovRad: number): void {
  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(s.lon, s.lat, s.height),
    orientation: { heading: CesiumMath.toRadians(s.heading), pitch: CesiumMath.toRadians(s.gimbalPitch), roll: 0 },
  });
  const frustum = viewer.camera.frustum;
  // The stage is letterboxed to the output aspect (wider than tall), so fov is the horizontal FOV.
  if (frustum instanceof PerspectiveFrustum) frustum.fov = hfovRad;
}

/** Cheap per-frame ground sample from what is already loaded; undefined if unknown. */
export function groundHeightAt(viewer: Viewer, lon: number, lat: number): number | undefined {
  const c = Cartographic.fromDegrees(lon, lat);
  const h = viewer.scene.sampleHeightSupported ? viewer.scene.sampleHeight(c) : undefined;
  if (h !== undefined) return h;
  return viewer.scene.globe.show ? viewer.scene.globe.getHeight(c) : undefined;
}

/** Loads the most detailed data at a spot (e.g. after teleporting) and returns its ground height. */
export async function groundHeightMostDetailed(viewer: Viewer, lon: number, lat: number, timeoutMs = 15000): Promise<number | undefined> {
  // Never rejects: tileset errors or terrain that is still loading just mean "unknown".
  const query = async (): Promise<number | undefined> => {
    try {
      if (viewer.scene.sampleHeightSupported) {
        const [r] = await viewer.scene.sampleHeightMostDetailed([Cartographic.fromDegrees(lon, lat)]);
        if (r && Number.isFinite(r.height)) return r.height;
      }
      if (viewer.scene.globe.show && viewer.terrainProvider.availability) {
        const [t] = await sampleTerrainMostDetailed(viewer.terrainProvider, [Cartographic.fromDegrees(lon, lat)]);
        if (t && Number.isFinite(t.height)) return t.height;
      }
    } catch (e) {
      console.warn('[scene] ground sampling failed', e);
    }
    return undefined;
  };
  const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), timeoutMs));
  return Promise.race([query(), timeout]);
}
