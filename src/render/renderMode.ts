import { Cesium3DTileset, type Viewer } from 'cesium';
import { sensorHorizontalFovRad } from '../engine/camera';
import type { Look } from '../engine/look';
import { applyDroneCamera, groundHeightMostDetailed, sceneSettled, setSceneTime } from '../engine/scene';
import { settle } from './settle';

export interface RenderView {
  lat: number;
  lon: number;
  /** WGS84 ellipsoidal height, meters (same convention as ViewState). */
  height: number;
  heading: number;
  /** Gimbal pitch in degrees; negative looks down. */
  pitch: number;
  /** 35mm-equivalent focal length; defaults to the Mini 4 Pro's 24 mm. */
  focal35?: number;
}

export interface RenderApi {
  ready: true;
  setView(v: RenderView): void;
  setTime(iso: string): void;
  /** Atmosphere and time-of-day grading; on unless the page was opened with `?look=0`. */
  setLook(on: boolean): void;
  groundHeight(lat: number, lon: number): Promise<number | null>;
  settle(opts?: { minStableFrames?: number; timeoutMs?: number }): Promise<{ settled: boolean; frames: number }>;
  /** The next rendered frame as a PNG data URL. */
  frame(): Promise<string>;
}

/** Resolves after the next frame Cesium actually draws. */
function nextRender(viewer: Viewer): Promise<void> {
  return new Promise((resolve) => {
    const remove = viewer.scene.postRender.addEventListener(() => {
      remove();
      resolve();
    });
    viewer.scene.requestRender();
  });
}

/**
 * Turns the page into a bare, full-window canvas for frame-by-frame capture: no HUD or UI,
 * full resolution, finer tiles. Driven from outside through `window.__render`.
 */
export function installRenderMode(viewer: Viewer, look?: Look): RenderApi {
  document.getElementById('flight-overlay')?.remove();
  document.getElementById('ui')?.remove();
  const stage = document.getElementById('stage')!;
  Object.assign(stage.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh' });
  // The capture pipeline burns in its own attribution line.
  (viewer.bottomContainer as HTMLElement).style.display = 'none';
  viewer.resolutionScale = 1;
  viewer.resize();

  const { primitives } = viewer.scene;
  for (let i = 0; i < primitives.length; i++) {
    const p = primitives.get(i);
    if (!(p instanceof Cesium3DTileset)) continue;
    p.maximumScreenSpaceError = 8;
    p.cacheBytes = 2 * 1024 ** 3;
    p.maximumCacheOverflowBytes = 1024 ** 3;
    // Uniform detail across the frame: no coarser tiles at the edges or in the distance while moving.
    p.foveatedScreenSpaceError = false;
    p.dynamicScreenSpaceError = false;
  }

  const api: RenderApi = {
    ready: true,
    setView(v) {
      // On a portrait canvas Cesium applies fov to the long (vertical) side, like a drone shooting true-vertical.
      applyDroneCamera(viewer, { lat: v.lat, lon: v.lon, height: v.height, heading: v.heading, gimbalPitch: v.pitch }, sensorHorizontalFovRad(v.focal35 ?? 24));
      viewer.scene.requestRender();
    },
    setTime(iso) {
      setSceneTime(viewer, new Date(iso));
    },
    setLook(on) {
      look?.setEnabled(on);
    },
    async groundHeight(lat, lon) {
      return (await groundHeightMostDetailed(viewer, lon, lat)) ?? null;
    },
    settle({ minStableFrames = 4, timeoutMs = 20000 } = {}) {
      return settle(() => sceneSettled(viewer), () => nextRender(viewer), { minStableFrames, timeoutMs });
    },
    frame() {
      return new Promise((resolve, reject) => {
        const remove = viewer.scene.postRender.addEventListener(() => {
          remove();
          try {
            resolve(viewer.scene.canvas.toDataURL('image/png'));
          } catch (e) {
            reject(e);
          }
        });
        viewer.scene.requestRender();
      });
    },
  };
  (window as unknown as { __render: RenderApi }).__render = api;
  return api;
}
