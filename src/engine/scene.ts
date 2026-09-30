import { JulianDate, ShadowMode, Viewer } from 'cesium';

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
