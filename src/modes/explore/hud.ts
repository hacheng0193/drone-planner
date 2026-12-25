import { type DroneState, type SpeedMode } from '../../engine/drone';
import { bearingDeg, horizontalDistance, normalizeDeg360 } from '../../engine/geo';
import { classifyLight, type LightDirection } from '../../engine/shot';
import { lightPhase, type LightPhase, type SunPosition } from '../../engine/sun';
import { t } from '../../i18n';
import { iconSvg } from '../../ui/icons';
import { createOrb, ORB_ACCENT } from '../../ui/orb';
import { el } from '../../util/dom';

export interface HudInput {
  drone: DroneState;
  takeoff: { lon: number; lat: number; groundHeight: number | null };
  ground: number | undefined;
  sun: SunPosition;
  maxAgl: number;
  speedMode: SpeedMode;
  /** [min, max] gimbal tilt of the current aircraft; defaults to straight down … level. */
  gimbalRange?: readonly [number, number];
}

export interface HudModel {
  heightText: string;
  aglText: string;
  distanceText: string;
  speedText: string;
  verticalSpeedText: string;
  gimbalText: string;
  modeText: string;
  headingDeg: number;
  /** Rounded heading with its compass point, e.g. `248° WSW`. */
  headingText: string;
  overLimit: boolean;
  /** Sun bearing relative to where the camera faces, in [-180, 180). */
  sunRelativeDeg: number;
  sunBelowHorizon: boolean;
  /** Bearing of the takeoff point relative to the camera; null while still on top of it. */
  homeRelativeDeg: number | null;
  /** Where the gimbal sits in its travel: 0 at the lowest tilt, 1 at the highest. */
  gimbalFraction: number;
  /** Where "level" sits on the same scale. */
  gimbalLevelFraction: number;
  phase: LightPhase;
  light: LightDirection;
}

const signedAngle = (deg: number) => normalizeDeg360(deg + 180) - 180;
const COMPASS_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;
/** Closer than this the bearing home is noise, not a direction. */
const HOME_MARKER_MIN_M = 15;

export function compassPoint(headingDeg: number): string {
  return COMPASS_POINTS[Math.round(normalizeDeg360(headingDeg) / 22.5) % 16];
}

function verticalSpeed(vUp: number): string {
  const v = Math.abs(vUp).toFixed(1);
  if (v === '0.0') return 'V.S 0.0 m/s';
  return `V.S ${vUp > 0 ? '↑' : '↓'}${v} m/s`;
}

export function hudModel(i: HudInput): HudModel {
  const h = i.takeoff.groundHeight === null ? null : i.drone.height - i.takeoff.groundHeight;
  const agl = i.ground === undefined ? null : i.drone.height - i.ground;
  const limitBasis = agl ?? h;
  const dist = horizontalDistance(i.takeoff, i.drone);
  const [gimbalMin, gimbalMax] = i.gimbalRange ?? [-90, 0];
  const span = gimbalMax - gimbalMin || 1;
  const fraction = (deg: number) => Math.min(1, Math.max(0, (deg - gimbalMin) / span));
  const heading = Math.round(normalizeDeg360(i.drone.heading)) % 360;
  return {
    heightText: h === null ? 'H --' : `H ${Math.round(h)} m`,
    aglText: agl === null ? 'AGL --' : `AGL ${Math.round(agl)} m`,
    distanceText: `D ${dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`}`,
    speedText: `H.S ${Math.hypot(i.drone.vForward, i.drone.vRight).toFixed(1)} m/s`,
    verticalSpeedText: verticalSpeed(i.drone.vUp),
    gimbalText: t('hud.gimbal', { deg: Math.round(i.drone.gimbalPitch) }),
    modeText: t(`speed.${i.speedMode}`),
    headingDeg: i.drone.heading,
    headingText: `${String(heading).padStart(3, '0')}° ${compassPoint(heading)}`,
    overLimit: limitBasis !== null && limitBasis > i.maxAgl,
    sunRelativeDeg: signedAngle(i.sun.azimuthDeg - i.drone.heading),
    sunBelowHorizon: i.sun.altitudeDeg < 0,
    homeRelativeDeg: dist < HOME_MARKER_MIN_M ? null : signedAngle(bearingDeg(i.drone, i.takeoff) - i.drone.heading),
    gimbalFraction: fraction(i.drone.gimbalPitch),
    gimbalLevelFraction: fraction(0),
    phase: lightPhase(i.sun.altitudeDeg),
    light: classifyLight(i.drone.heading, i.sun),
  };
}

/** `"H.S 15.0 m/s"` → label `H.S`, value `15.0 m/s`: the readouts are built as one string, shown as two. */
export function splitStat(text: string): { label: string; value: string } {
  const i = text.indexOf(' ');
  return i < 0 ? { label: text, value: '' } : { label: text.slice(0, i), value: text.slice(i + 1) };
}

export type StatsMode = 'full' | 'compact' | 'hidden';
const STATS_ORDER: readonly StatsMode[] = ['full', 'compact', 'hidden'];
const STATS_KEY = 'dp:hudStats';

export function nextStatsMode(m: StatsMode): StatsMode {
  return STATS_ORDER[(STATS_ORDER.indexOf(m) + 1) % STATS_ORDER.length];
}

function readStatsMode(): StatsMode {
  const fallback = document.body.classList.contains('touch') ? 'compact' : 'full';
  try {
    const v = window.localStorage.getItem(STATS_KEY);
    return STATS_ORDER.find((m) => m === v) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Heading tape: pixels per degree, and how far to each side of the nose it shows. */
const TAPE_PX_PER_DEG = 3;
const TAPE_HALF_SPAN_DEG = 60;
const TAPE_START_DEG = -180;
const TAPE_END_DEG = 540;
const CARDINALS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

function buildTapeStrip(): HTMLElement {
  const strip = el('div', 'hud-tape-strip');
  strip.style.width = `${(TAPE_END_DEG - TAPE_START_DEG) * TAPE_PX_PER_DEG}px`;
  for (let d = TAPE_START_DEG; d <= TAPE_END_DEG; d += 5) {
    const deg = normalizeDeg360(d);
    const major = deg % 15 === 0;
    const tick = el('i', major ? 'major' : undefined);
    tick.style.left = `${(d - TAPE_START_DEG) * TAPE_PX_PER_DEG}px`;
    strip.append(tick);
    if (!major) continue;
    const cardinal = CARDINALS[deg];
    // Labels every 30°, plus the four intercardinals.
    if (cardinal === undefined && deg % 30 !== 0) continue;
    const label = el('span', cardinal ? (cardinal.length === 1 ? 'cardinal' : 'intercardinal') : undefined, cardinal ?? String(deg));
    label.style.left = tick.style.left;
    strip.append(label);
  }
  return strip;
}

class Stat {
  readonly root: HTMLElement;
  private readonly label = el('span', 'hud-stat-label');
  private readonly value = el('span', 'hud-stat-value');
  private text = '';

  constructor(className: string) {
    this.root = el('div', `hud-stat ${className}`);
    this.root.append(this.label, this.value);
  }

  set(text: string): void {
    if (text === this.text) return;
    this.text = text;
    const s = splitStat(text);
    this.label.textContent = s.label;
    this.value.textContent = s.value;
  }
}

export class Hud {
  private readonly root = el('div', 'hud');
  private readonly mode = el('div', 'mode');
  private readonly alt = new Stat('alt');
  private readonly agl = new Stat('alt hud-extra');
  private readonly dist = new Stat('');
  private readonly speed = new Stat('');
  private readonly vspeed = new Stat('hud-extra');
  private readonly gimbal = new Stat('hud-extra');
  private readonly tapeStrip = buildTapeStrip();
  private readonly tapeReadout = el('div', 'hud-tape-readout');
  private readonly sunMarker = el('div', 'hud-tape-marker sun');
  private readonly homeMarker = el('div', 'hud-tape-marker home');
  private readonly gimbalKnob = el('i', 'hud-gimbal-knob');
  private readonly gimbalLevel = el('i', 'hud-gimbal-level');
  private readonly gimbalValue = el('span', 'hud-gimbal-value');
  private readonly light = el('div', 'hud-chip hud-light');
  private readonly lightText = el('span');
  private readonly streaming = el('div', 'hud-chip hud-streaming');
  private readonly streamingOrb = createOrb(20, ORB_ACCENT);
  private statsMode: StatsMode = readStatsMode();
  private lightKey = '';

  constructor(stage: HTMLElement) {
    const stats = el('div', 'hud-stats');
    const grid = el('div', 'hud-stat-grid');
    grid.append(this.alt.root, this.dist.root, this.speed.root, this.agl.root, this.vspeed.root, this.gimbal.root);
    stats.append(this.mode, grid, el('div', 'hud-warn', t('hud.overLimit')));

    const thirds = el('div', 'hud-grid');
    thirds.innerHTML = '<i style="left:33.333%"></i><i style="left:66.666%"></i><b style="top:33.333%"></b><b style="top:66.666%"></b>';
    const reticle = el('div', 'hud-reticle');

    const tape = el('div', 'hud-tape');
    const tapeWindow = el('div', 'hud-tape-window');
    this.sunMarker.innerHTML = iconSvg('sun', 14);
    this.homeMarker.innerHTML = iconSvg('home', 13);
    tapeWindow.append(this.tapeStrip, this.sunMarker, this.homeMarker);
    tape.append(this.tapeReadout, tapeWindow, el('i', 'hud-tape-pointer'));

    const gimbalScale = el('div', 'hud-gimbal');
    const track = el('div', 'hud-gimbal-track');
    track.append(this.gimbalLevel, this.gimbalKnob);
    gimbalScale.append(track, this.gimbalValue);

    const chips = el('div', 'hud-chips');
    this.light.innerHTML = iconSvg('sun', 14);
    this.light.append(this.lightText);
    this.streamingOrb.setRunning(false);
    this.streaming.append(this.streamingOrb.canvas, el('span', undefined, t('hud.streaming')));
    chips.append(this.light, this.streaming);

    const hint = el('div', 'hud-hint', t('hud.hint'));
    setTimeout(() => hint.classList.add('hidden'), 8000);

    this.root.append(thirds, reticle, tape, chips, gimbalScale, stats, hint);
    stage.append(this.root);
    this.applyStatsMode();
  }

  update(m: HudModel): void {
    this.mode.textContent = m.modeText;
    this.alt.set(m.heightText);
    this.agl.set(m.aglText);
    this.dist.set(m.distanceText);
    this.speed.set(m.speedText);
    this.vspeed.set(m.verticalSpeedText);
    this.gimbal.set(m.gimbalText);
    this.root.classList.toggle('over', m.overLimit);

    const half = TAPE_HALF_SPAN_DEG * TAPE_PX_PER_DEG;
    const offset = half - (normalizeDeg360(m.headingDeg) - TAPE_START_DEG) * TAPE_PX_PER_DEG;
    this.tapeStrip.style.transform = `translateX(${offset.toFixed(1)}px)`;
    this.tapeReadout.textContent = m.headingText;
    this.placeMarker(this.sunMarker, m.sunRelativeDeg);
    this.sunMarker.classList.toggle('below', m.sunBelowHorizon);
    this.homeMarker.hidden = m.homeRelativeDeg === null;
    if (m.homeRelativeDeg !== null) this.placeMarker(this.homeMarker, m.homeRelativeDeg);

    this.gimbalKnob.style.bottom = `${(m.gimbalFraction * 100).toFixed(1)}%`;
    this.gimbalLevel.style.bottom = `${(m.gimbalLevelFraction * 100).toFixed(1)}%`;
    this.gimbalValue.textContent = splitStat(m.gimbalText).value;

    const lightKey = `${m.phase}/${m.light}`;
    if (lightKey !== this.lightKey) {
      this.lightKey = lightKey;
      this.light.dataset.phase = m.phase;
      // "Sun below the horizon" already says night; do not repeat it.
      this.lightText.textContent = m.light === 'night' ? t(`phase.${m.phase}`) : `${t(`phase.${m.phase}`)} · ${t(`light.${m.light}`)}`;
    }
  }

  /** Shows a small notice while finer map tiles are still arriving for the current view. */
  setStreaming(on: boolean): void {
    this.streaming.classList.toggle('on', on);
    this.streamingOrb.setRunning(on);
  }

  /** Keeps a marker on the tape; beyond its ends it is pinned to the edge it lies toward. */
  private placeMarker(marker: HTMLElement, relativeDeg: number): void {
    const clamped = Math.max(-TAPE_HALF_SPAN_DEG, Math.min(TAPE_HALF_SPAN_DEG, relativeDeg));
    marker.style.left = `${((clamped + TAPE_HALF_SPAN_DEG) * TAPE_PX_PER_DEG).toFixed(1)}px`;
    marker.classList.toggle('off-left', relativeDeg < -TAPE_HALF_SPAN_DEG);
    marker.classList.toggle('off-right', relativeDeg > TAPE_HALF_SPAN_DEG);
  }

  /** Full → compact (height and speed only) → hidden; remembered per device. */
  cycleStats(): void {
    this.statsMode = nextStatsMode(this.statsMode);
    this.applyStatsMode();
    try {
      window.localStorage.setItem(STATS_KEY, this.statsMode);
    } catch {
      // Forgetting the choice only means the full readout shows again next time.
    }
  }

  private applyStatsMode(): void {
    for (const m of STATS_ORDER) this.root.classList.toggle(`stats-${m}`, m === this.statsMode);
  }

  toggleGrid(): void {
    this.root.classList.toggle('grid');
  }
}
