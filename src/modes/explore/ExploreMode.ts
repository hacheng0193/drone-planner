import { Cartesian3, Math as CesiumMath, type Viewer } from 'cesium';
import { normalizeDeg360 } from '../../engine/geo';
import { captureFrame } from '../../engine/capture';
import { aspectRatio, sensorHorizontalFovRad, type OutputAspect } from '../../engine/camera';
import {
  adjustGimbal,
  advanceDrone,
  initialDrone,
  isSafeSpot,
  nextSpeedMode,
  resolveGround,
  settleSpawn,
  trustGround,
  NO_INPUT,
  type DroneState,
  type SafeSpot,
  type SpeedMode,
} from '../../engine/drone';
import { applyDroneCamera, groundHeightAt, groundHeightMostDetailed, sceneSettled } from '../../engine/scene';
import { sunPosition } from '../../engine/sun';
import { t } from '../../i18n';
import { getLens, getProfile, lensLabel, type DroneProfile, type Lens } from '../../profiles/drones';
import type { AppStore } from '../../state/appStore';
import { newShot, type Shot, type ViewState } from '../../state/project';
import { CHROME, fitAspect, stageRect, type Rect } from '../../ui/layout';
import type { MinimapTelemetry } from '../../ui/minimap/Minimap';
import type { KeepTime } from '../../ui/timePanel';
import { GamepadController } from './gamepad';
import { Hud, hudModel } from './hud';
import { combineInputs, keysToInput } from './input';
import { KeyboardController } from './keyboard';
import { TouchControls } from './touchControls';
import { LatestOnly } from '../../util/latestOnly';
import { AdaptiveResolution, GroundSampleGate } from '../../engine/renderScheduling';
import { setAdaptiveScale } from '../../engine/quality';

/** 國父紀念館廣場:開闊地面,正對台北 101 */
export const DEFAULT_START = { lat: 25.04, lon: 121.5602 };
/** Held while ground is still unknown after a teleport; above any terrain on Earth. */
const SAFE_WAIT_HEIGHT = 9000;
const START_AGL = 30;
const GROUND_SAMPLE_MS = 100;

export interface ExploreOptions {
  viewer: Viewer;
  stage: HTMLElement;
  overlay: HTMLElement;
  store: AppStore;
  getInstant(): Date;
  onViewChange(view: ViewState): void;
  onLocationChange(lat: number, lon: number, keep: KeepTime): void;
  onStatus(status: { lensLabel: string; aspect: OutputAspect }): void;
  onNotice(message: string): void;
  onCaptureKey(): void;
  onTelemetry(t: MinimapTelemetry): void;
  onToggleMinimap(): void;
  /** Where per-controller gamepad mappings are kept. */
  storage: Pick<Storage, 'getItem'>;
  /** Show on-screen sticks and buttons (touch devices). */
  touch: boolean;
}

export class ExploreMode {
  private active = true;
  private drone: DroneState = initialDrone(DEFAULT_START.lon, DEFAULT_START.lat, 500);
  private takeoff: { lon: number; lat: number; groundHeight: number | null } = { ...DEFAULT_START, groundHeight: null };
  private ground: number | undefined;
  private lastSafe: SafeSpot = { ...DEFAULT_START };
  private pendingAgl: number | null = null;
  private lensIndex = 0;
  private aspect: OutputAspect = '16:9';
  private speedMode: SpeedMode = 'normal';
  /** Teleports are async (ground loading); a newer move or a jump to a saved view supersedes them. */
  private readonly moves = new LatestOnly();
  private lastFrame = performance.now();
  private lastSample = 0;
  private minRenderScale = 0.7;
  private quality = new AdaptiveResolution();
  private readonly groundSamples = new GroundSampleGate();
  private lastCamera: {lon:number;lat:number;height:number;heading:number;pitch:number;fov:number} | null = null;
  private readonly keyboard: KeyboardController;
  readonly gamepad: GamepadController;
  private readonly hud: Hud;
  private readonly touch: TouchControls | null;
  private chromeBottom: number = CHROME.bottom;
  /** Pointer drag on the camera view since the last frame, in CSS pixels. */
  private lookDx = 0;
  private lookDy = 0;
  /** Set by planning mode: the camera is fitted inside this rect (app coordinates) instead of the full window. */
  private area: Rect | null = null;

  constructor(private readonly o: ExploreOptions) {
    o.viewer.scene.screenSpaceCameraController.enableInputs = false;
    this.keyboard = new KeyboardController(o.stage, (code) => this.onAction(code));
    this.gamepad = new GamepadController(o.storage, (code) => this.onAction(code));
    this.hud = new Hud(o.overlay);
    this.touch = o.touch ? new TouchControls(o.overlay, (code) => this.onAction(code)) : null;
    // preUpdate runs before Cesium checks camera changes and updates tiles for this frame, so the
    // new drone pose drives tile selection and camera.changed in the same frame.
    o.viewer.scene.preUpdate.addEventListener(() => this.frame());
    o.viewer.scene.postRender.addEventListener(() => this.sample());
    this.installPointerLook(o.stage);
    window.addEventListener('resize', () => this.layout());
    window.visualViewport?.addEventListener('resize', () => this.layout());
    this.layout();
    this.emitStatus();
  }

  /** Dragging the picture turns the aircraft and tilts the gimbal, as if grabbing the scene. */
  private installPointerLook(stage: HTMLElement): void {
    let pointer: number | null = null;
    let x = 0;
    let y = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (!this.active || this.moves.busy || e.button !== 0 || pointer !== null) return;
      pointer = e.pointerId;
      x = e.clientX;
      y = e.clientY;
      stage.setPointerCapture?.(e.pointerId);
      stage.classList.add('looking');
    });
    stage.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointer) return;
      this.lookDx += e.clientX - x;
      this.lookDy += e.clientY - y;
      x = e.clientX;
      y = e.clientY;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      stage.classList.remove('looking');
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  private get profile(): DroneProfile {
    return getProfile(this.o.store.get().droneProfileId);
  }

  private get lens(): Lens {
    return getLens(this.profile, this.lensIndex);
  }

  async start(view: ViewState | null): Promise<void> {
    if (view) this.applyView(view);
    else await this.teleport(DEFAULT_START.lat, DEFAULT_START.lon);
  }

  applyView(v: ViewState): void {
    this.moves.cancel();
    this.lastFrame = performance.now();
    this.drone = initialDrone(v.lon, v.lat, v.height, v.heading, v.pitch);
    const takeoff: { lon: number; lat: number; groundHeight: number | null } = { lon: v.lon, lat: v.lat, groundHeight: null };
    this.takeoff = takeoff;
    this.ground = undefined;
    this.lastSafe = { lon: v.lon, lat: v.lat };
    this.pendingAgl = null;
    // The first per-frame sample may come from coarse tiles (hundreds of metres off in mountains);
    // replace it with the most detailed ground once loaded, unless the view changed meanwhile.
    void groundHeightMostDetailed(this.o.viewer, v.lon, v.lat).then((g) => {
      if (g !== undefined && this.takeoff === takeoff) takeoff.groundHeight = g;
    });
    this.lensIndex = v.lensIndex;
    this.aspect = v.aspect;
    this.layout();
    this.emitStatus();
    this.o.onLocationChange(v.lat, v.lon, 'instant');
  }

  /** Jumps to a new place and hovers START_AGL above the real ground there (works on mountains too). */
  async teleport(lat: number, lon: number): Promise<void> {
    const op = this.moves.begin();
    try {
      this.lastCamera = null;
      this.o.viewer.camera.setView({
        destination: Cartesian3.fromDegrees(lon, lat, 10000),
        orientation: { heading: 0, pitch: -CesiumMath.PI_OVER_TWO, roll: 0 },
      });
      const ground = await groundHeightMostDetailed(this.o.viewer, lon, lat);
      if (!op.isCurrent()) return; // superseded by a newer search, map pick or saved-shot jump
      // Unknown ground: wait high up (never inside a mountain) and drop down once it is sampled.
      this.drone = initialDrone(lon, lat, ground === undefined ? SAFE_WAIT_HEIGHT : ground + START_AGL, this.drone.heading);
      this.pendingAgl = ground === undefined ? START_AGL : null;
      if (ground === undefined) this.o.onNotice(t('explore.groundLoading'));
      this.takeoff = { lon, lat, groundHeight: ground ?? null };
      this.ground = ground;
      this.lastSafe = { lon, lat };
      this.o.onLocationChange(lat, lon, 'wallTime');
    } finally {
      op.end();
      this.lastFrame = performance.now();
    }
  }

  resetLens(): void {
    this.lensIndex = 0;
    this.emitStatus();
  }

  currentView(): ViewState {
    const d = this.drone;
    return {
      lat: d.lat,
      lon: d.lon,
      height: d.height,
      heading: d.heading,
      pitch: d.gimbalPitch,
      time: this.o.getInstant().toISOString(),
      profileId: this.profile.id,
      lensIndex: this.lensIndex,
      aspect: this.aspect,
    };
  }

  /** withThumbnail must be false for Google sources: Google Maps content may not be stored. */
  async captureShot(withThumbnail: boolean): Promise<Shot> {
    // Mid-teleport the camera shows the 10 km overview, not the drone's view.
    if (this.moves.busy) throw new Error(t('explore.captureBusy'));
    const thumbnail = withThumbnail ? await captureFrame(this.o.viewer) : undefined;
    const altAgl = this.ground === undefined ? null : this.drone.height - this.ground;
    return newShot(this.currentView(), altAgl, thumbnail);
  }

  private onAction(code: string): void {
    if (!this.active) return;
    switch (code) {
      case 'KeyV':
        this.aspect = this.aspect === '16:9' ? '4:3' : '16:9';
        this.layout();
        this.emitStatus();
        break;
      case 'KeyC':
        this.speedMode = nextSpeedMode(this.speedMode);
        break;
      case 'KeyF':
        this.o.onCaptureKey();
        break;
      case 'KeyM':
        this.o.onToggleMinimap();
        break;
      case 'KeyG':
        this.hud.toggleGrid();
        break;
      case 'KeyI':
        this.hud.cycleStats();
        break;
      case 'KeyL':
        this.lensIndex = (this.lensIndex + 1) % this.profile.lenses.length;
        this.emitStatus();
        break;
    }
  }

  private frame(): void {
    const now = performance.now();
    const dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (!this.active) return;
    if (this.moves.busy) return;

    const range = this.profile.gimbalPitchRange;
    const input = combineInputs(combineInputs(keysToInput(this.keyboard.pressed), this.gamepad.poll()), this.touch?.input ?? NO_INPUT);
    let next = advanceDrone(this.drone, input, dt, this.speedMode, range);
    const wheel = this.keyboard.consumeWheelDegrees();
    if (wheel !== 0) next = adjustGimbal(next, wheel, range);
    const fov = sensorHorizontalFovRad(this.lens.focal35);
    if (this.lookDx !== 0 || this.lookDy !== 0) {
      // One frame-width of drag sweeps one field of view, so the point under the cursor follows it.
      const degPerPx = CesiumMath.toDegrees(fov) / Math.max(1, this.o.stage.clientWidth);
      next = adjustGimbal({ ...next, heading: normalizeDeg360(next.heading - this.lookDx * degPerPx) }, this.lookDy * degPerPx, range);
      this.lookDx = 0;
      this.lookDy = 0;
    }
    this.drone = resolveGround(next, this.ground, this.lastSafe);

    const d = this.drone;
    const previous = this.lastCamera;
    const changed = !previous || d.lon !== previous.lon || d.lat !== previous.lat || d.height !== previous.height ||
      d.heading !== previous.heading || d.gimbalPitch !== previous.pitch || fov !== previous.fov;
    const scale = this.quality.update(now, dt * 1000, changed);
    if (scale !== null) {
      setAdaptiveScale(this.o.viewer, scale);
      this.o.viewer.scene.requestRender();
    }
    if (changed) {
      applyDroneCamera(this.o.viewer, d, fov);
      this.lastCamera = { lon:d.lon, lat:d.lat, height:d.height, heading:d.heading, pitch:d.gimbalPitch, fov };
      this.o.viewer.scene.requestRender();
      this.o.onViewChange(this.currentView());
    }
  }

  /** Runs after render (picking inside preRender is unsafe), throttled. */
  private sample(): void {
    if (!this.active) return;
    if (this.moves.busy) return;
    const now = performance.now();
    const settledScene = sceneSettled(this.o.viewer);
    const didSample = this.groundSamples.shouldSample(now, this.drone.lon, this.drone.lat, settledScene, this.ground !== undefined);
    if (didSample) {
      this.ground = trustGround(
        groundHeightAt(this.o.viewer, this.drone.lon, this.drone.lat),
        this.drone.height,
        settledScene,
      );
    }
    if (now - this.lastSample < GROUND_SAMPLE_MS && !didSample) return;
    this.lastSample = now;
    const settled = settleSpawn(this.drone, this.ground, this.pendingAgl);
    this.drone = settled.state;
    this.pendingAgl = settled.pendingAgl;
    if (this.takeoff.groundHeight === null && this.ground !== undefined) this.takeoff.groundHeight = this.ground;
    // Only positions whose ground was actually sampled can serve as a fallback when blocked.
    if (isSafeSpot(this.drone, this.ground)) this.lastSafe = { lon: this.drone.lon, lat: this.drone.lat };
    this.hud.update(
      hudModel({
        drone: this.drone,
        takeoff: this.takeoff,
        ground: this.ground,
        sun: sunPosition(this.o.getInstant(), this.drone.lat, this.drone.lon),
        maxAgl: this.profile.maxAglMeters,
        speedMode: this.speedMode,
        gimbalRange: this.profile.gimbalPitchRange,
      }),
    );
    this.hud.setStreaming(!settledScene);
    this.o.onTelemetry({
      lon: this.drone.lon,
      lat: this.drone.lat,
      heading: this.drone.heading,
      hfovRad: sensorHorizontalFovRad(this.lens.focal35),
      takeoff: this.takeoff,
    });
  }

  /** How far the render buffer may shrink while moving; follows the chosen picture quality. */
  setMinRenderScale(scale: number): void {
    this.minRenderScale = scale;
    this.quality = new AdaptiveResolution(scale);
    setAdaptiveScale(this.o.viewer, 1);
    this.o.viewer.scene.requestRender();
  }

  /** Height the bottom dock currently takes (it can be collapsed on touch devices). */
  setChromeBottom(px: number): void {
    this.chromeBottom = px;
    this.layout();
  }

  /** Planning mode places the camera; null returns to the full-window flight layout. */
  setArea(area: Rect | null): void {
    this.area = area;
    this.layout();
  }

  layout(): void {
    // Planning keeps placing the camera while flying is paused (mission preview, swapped views).
    if (!this.active && !this.area) return;
    this.touch?.reset();
    const app = this.o.stage.parentElement!;
    let r: Rect, top: number, bottom: number, overlayLeft = 0, overlayWidth: number | null = null;
    if (this.area) {
      const a = this.area, fit = fitAspect(a.width, a.height, aspectRatio(this.aspect));
      r = { ...fit, left: a.left + fit.left, top: a.top + fit.top };
      top = a.top; bottom = app.getBoundingClientRect().height - a.top - a.height;
      overlayLeft = a.left; overlayWidth = a.width;
    } else {
      const fullscreen = app.classList.contains('flight-fullscreen');
      top = fullscreen ? 0 : document.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? CHROME.top;
      bottom = fullscreen ? 0 : this.chromeBottom;
      const { width, height } = app.getBoundingClientRect();
      r = stageRect(width, height, aspectRatio(this.aspect), bottom, top);
    }
    Object.assign(this.o.overlay.style, {
      top: `${top}px`, bottom: `${bottom}px`, left: `${overlayLeft}px`,
      right: overlayWidth === null ? '0px' : 'auto', width: overlayWidth === null ? '' : `${overlayWidth}px`,
    });
    this.o.overlay.style.setProperty('--camera-left', `${r.left - overlayLeft}px`);
    this.o.overlay.style.setProperty('--camera-top', `${r.top - top}px`);
    this.o.overlay.style.setProperty('--camera-width', `${r.width}px`);
    this.o.overlay.style.setProperty('--camera-height', `${r.height}px`);
    this.o.overlay.classList.toggle('has-side-space', r.left - overlayLeft >= 112);
    this.o.overlay.classList.toggle('dock-open', bottom > 0);
    Object.assign(this.o.stage.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      right: 'auto',
      bottom: 'auto',
    });
    this.o.viewer.resize();
  }

  private emitStatus(): void {
    this.o.onStatus({ lensLabel: lensLabel(this.lens), aspect: this.aspect });
  }

  setActive(active: boolean): void {
    this.active = active;
    this.lookDx = 0;
    this.lookDy = 0;
    this.o.overlay.hidden = !active;
    this.touch?.reset();
    this.moves.cancel();
    this.keyboard.setEnabled(active);
    this.lastFrame = performance.now();
    this.lastCamera = null;
    this.quality = new AdaptiveResolution(this.minRenderScale);
    if (active) {
      setAdaptiveScale(this.o.viewer, 1);
      this.layout();
      this.o.viewer.scene.requestRender();
    }
  }
}
