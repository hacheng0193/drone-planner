import { type DroneState, type SpeedMode } from '../../engine/drone';
import { horizontalDistance, normalizeDeg360 } from '../../engine/geo';
import type { SunPosition } from '../../engine/sun';
import { t } from '../../i18n';
import { el } from '../../util/dom';

export interface HudInput {
  drone: DroneState;
  takeoff: { lon: number; lat: number; groundHeight: number | null };
  ground: number | undefined;
  sun: SunPosition;
  maxAgl: number;
  speedMode: SpeedMode;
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
  overLimit: boolean;
  /** Sun bearing relative to where the camera faces, in [-180, 180). */
  sunRelativeDeg: number;
  sunBelowHorizon: boolean;
}

const signedAngle = (deg: number) => normalizeDeg360(deg + 180) - 180;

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
  return {
    heightText: h === null ? 'H --' : `H ${Math.round(h)} m`,
    aglText: agl === null ? 'AGL --' : `AGL ${Math.round(agl)} m`,
    distanceText: `D ${dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${Math.round(dist)} m`}`,
    speedText: `H.S ${Math.hypot(i.drone.vForward, i.drone.vRight).toFixed(1)} m/s`,
    verticalSpeedText: verticalSpeed(i.drone.vUp),
    gimbalText: t('hud.gimbal', { deg: Math.round(i.drone.gimbalPitch) }),
    modeText: t(`speed.${i.speedMode}`),
    headingDeg: i.drone.heading,
    overLimit: limitBasis !== null && limitBasis > i.maxAgl,
    sunRelativeDeg: signedAngle(i.sun.azimuthDeg - i.drone.heading),
    sunBelowHorizon: i.sun.altitudeDeg < 0,
  };
}

const COMPASS_SVG = `<svg class="hud-compass" viewBox="-50 -50 100 100" aria-hidden="true">
  <circle class="ring" r="44"></circle>
  <g class="north"><text y="-31" text-anchor="middle" dominant-baseline="middle">N</text></g>
  <g class="sun"><circle cy="-38" r="6"></circle></g>
  <polygon class="me" points="0,-14 8,8 0,3 -8,8"></polygon>
</svg>`;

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

export class Hud {
  private readonly root = el('div', 'hud');
  private readonly mode = el('div', 'mode');
  private readonly alt = el('div', 'alt');
  private readonly agl = el('div', 'alt');
  private readonly dist = el('div', 'hud-extra');
  private readonly speed = el('div');
  private readonly vspeed = el('div', 'hud-extra');
  private readonly gimbal = el('div', 'hud-extra');
  private statsMode: StatsMode = readStatsMode();
  private readonly north: SVGGElement;
  private readonly sun: SVGGElement;

  constructor(stage: HTMLElement) {
    const stats = el('div', 'hud-stats');
    stats.append(this.mode, this.alt, this.agl, this.dist, this.speed, this.vspeed, this.gimbal, el('div', 'hud-warn', t('hud.overLimit')));

    const grid = el('div', 'hud-grid');
    grid.innerHTML = '<i style="left:33.333%"></i><i style="left:66.666%"></i><b style="top:33.333%"></b><b style="top:66.666%"></b>';

    const compassHost = el('div');
    compassHost.innerHTML = COMPASS_SVG;
    const svg = compassHost.firstElementChild as SVGSVGElement;
    this.north = svg.querySelector<SVGGElement>('.north')!;
    this.sun = svg.querySelector<SVGGElement>('.sun')!;

    const hint = el('div', 'hud-hint', t('hud.hint'));
    setTimeout(() => hint.classList.add('hidden'), 8000);

    this.root.append(grid, stats, svg, hint);
    stage.append(this.root);
    this.applyStatsMode();
  }

  update(m: HudModel): void {
    this.mode.textContent = m.modeText;
    this.alt.textContent = m.heightText;
    this.agl.textContent = m.aglText;
    this.dist.textContent = m.distanceText;
    this.speed.textContent = m.speedText;
    this.vspeed.textContent = m.verticalSpeedText;
    this.gimbal.textContent = m.gimbalText;
    this.root.classList.toggle('over', m.overLimit);
    this.north.setAttribute('transform', `rotate(${(-m.headingDeg).toFixed(1)})`);
    this.sun.setAttribute('transform', `rotate(${m.sunRelativeDeg.toFixed(1)})`);
    this.sun.classList.toggle('below', m.sunBelowHorizon);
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
