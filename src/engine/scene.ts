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
import { pickGroundHeight, type DroneState } from './drone';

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
    shadows: false,
    terrainShadows: ShadowMode.ENABLED,
    requestRenderMode: true,
    maximumRenderTimeChange: Number.POSITIVE_INFINITY,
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
  viewer.scene.requestRender();
}

export function applyDroneCamera(viewer: Viewer, s: Pick<DroneState, 'lon' | 'lat' | 'height' | 'heading' | 'gimbalPitch'>, hfovRad: number): void {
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
  const sceneSample = viewer.scene.sampleHeightSupported ? viewer.scene.sampleHeight(c) : undefined;
  const terrainSample = viewer.scene.globe.show ? viewer.scene.globe.getHeight(c) : undefined;
  return pickGroundHeight(sceneSample, terrainSample);
}

/** True once every 3D tileset (and the globe, if shown) has finished loading the current view. */
export function sceneSettled(viewer: Viewer): boolean {
  const { primitives, globe } = viewer.scene;
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives.get(i) as { tilesLoaded?: boolean };
    if (p.tilesLoaded === false) return false;
  }
  return !globe.show || globe.tilesLoaded;
}

/** Loads the most detailed data at a spot (e.g. after teleporting) and returns its ground height. */
export async function groundHeightMostDetailed(viewer: Viewer, lon: number, lat: number, timeoutMs = 15000): Promise<number | undefined> {
  // Never rejects: tileset errors or terrain that is still loading just mean "unknown".
  const query = async (): Promise<number | undefined> => {
    try {
      if (viewer.scene.sampleHeightSupported) {
        const [r] = await viewer.scene.sampleHeightMostDetailed([Cartographic.fromDegrees(lon, lat)]);
        const h = pickGroundHeight(r?.height, undefined);
        if (h !== undefined) return h;
      }
      if (viewer.scene.globe.show && viewer.terrainProvider.availability) {
        const [t] = await sampleTerrainMostDetailed(viewer.terrainProvider, [Cartographic.fromDegrees(lon, lat)]);
        const h = pickGroundHeight(undefined, t?.height);
        if (h !== undefined) return h;
      }
    } catch (e) {
      console.warn('[scene] ground sampling failed', e);
    }
    return undefined;
  };
  const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), timeoutMs));
  return Promise.race([query(), timeout]);
}
