import type { Viewer } from 'cesium';
import { sensorHorizontalFovRad } from '../../engine/camera';
import { buildMission, sampleMission, type Mission, type MissionSample } from '../../engine/missionSim';
import { applyDroneCamera, setSceneTime } from '../../engine/scene';
import { t } from '../../i18n';
import { getLens, getProfile } from '../../profiles/drones';
import type { AppStore } from '../../state/appStore';
import type { Shot } from '../../state/project';
import { el } from '../../util/dom';

const RATES = [1, 2, 4] as const;

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Status line for the current moment of the preview (waypoints shown 1-based). */
export function describeSample(s: MissionSample, mission: Mission, now: number, shots: readonly Shot[]): string {
  const n = s.index + 1;
  if (s.phase === 'approach') return t('player.approach', { speed: s.speed.toFixed(1) });
  if (s.phase === 'fly') return t('player.toward', { n, speed: s.speed.toFixed(1) });
  if (s.phase === 'action') return t('player.photo', { n });
  const end = mission.segments.find(g => g.phase === 'hover' && g.index === s.index)?.end ?? now;
  return shots[s.index]?.holdSec ? t('player.hover', { n, sec: Math.max(0, end - now).toFixed(1) }) : `#${n}`;
}

/** Plays the simulated mission on the camera viewer; flying is paused by the owner while it runs. */
export class MissionPlayer {
  private readonly bar = el('div', 'mission-bar');
  private readonly status = el('div', 'mission-status');
  private readonly playButton = el('button', 'mission-play');
  private readonly range = el('input');
  private readonly clock = el('span', 'mission-clock');
  private readonly ticks = el('div', 'mission-ticks');
  private readonly rateButtons: HTMLButtonElement[];
  private mission: Mission | null = null;
  private shots: readonly Shot[] = [];
  private time = 0;
  private rate: number = 1;
  private paused = false;
  private last = 0;
  private run = 0;
  private projectId = '';
  private lastPhase = '';
  private takeoff: unknown;
  private scrubbing = false;

  constructor(private readonly o: {
    parent: HTMLElement; viewer: Viewer; stage: HTMLElement; store: AppStore;
    onSample: (s: MissionSample) => void; onStop: () => void;
  }) {
    this.playButton.type = 'button';
    this.playButton.addEventListener('click', () => this.togglePause());
    this.range.type = 'range'; this.range.min = '0'; this.range.step = '0.1';
    this.range.setAttribute('aria-label', t('player.timeline'));
    this.range.addEventListener('input', () => { this.time = Number(this.range.value); this.show(); });
    this.range.addEventListener('pointerdown', () => { this.scrubbing = true; });
    window.addEventListener('pointerup', () => { this.scrubbing = false; });
    const track = el('div', 'mission-track'); track.append(this.ticks, this.range);
    this.rateButtons = RATES.map(r => {
      const b = el('button', 'mission-rate', `${r}×`); b.type = 'button';
      b.addEventListener('click', () => { this.rate = r; this.syncButtons(); });
      return b;
    });
    const exit = el('button', 'mission-exit', t('player.exit')); exit.type = 'button';
    exit.addEventListener('click', () => this.stop());
    this.bar.append(this.playButton, track, this.clock, ...this.rateButtons, exit);
    this.bar.hidden = this.status.hidden = true;
    o.parent.append(this.status, this.bar);
    o.store.subscribe(p => {
      if (!this.active) return;
      if (p.id !== this.projectId || !p.shots.length) { this.stop(); return; }
      if (p.shots !== this.shots || p.flightSpeed !== this.mission?.speed || p.takeoff !== this.takeoff) this.rebuild();
    });
    window.addEventListener('keydown', e => {
      if (!this.active) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input:not([type=range]),select,textarea')) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.stop(); }
    });
  }

  get active(): boolean { return this.mission !== null; }

  start(): void {
    const p = this.o.store.get();
    if (!p.shots.length) return;
    this.projectId = p.id; this.time = 0; this.paused = false; this.lastPhase = '';
    this.rebuild();
    this.bar.hidden = this.status.hidden = false;
    const run = ++this.run;
    this.last = performance.now();
    const tick = (now: number) => {
      if (run !== this.run || !this.mission) return;
      const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now;
      if (!this.paused) {
        this.time = Math.min(this.mission.duration, this.time + dt * this.rate);
        if (this.time >= this.mission.duration) this.paused = true;
      }
      this.show();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  stop(): void {
    if (!this.active) return;
    this.run++; this.mission = null;
    this.bar.hidden = this.status.hidden = true;
    this.o.onStop();
  }

  seekToWaypoint(index: number): void {
    if (!this.mission) return;
    this.time = this.mission.arrivals[index] ?? this.time;
    this.show();
  }

  private togglePause(): void {
    if (!this.mission) return;
    if (this.paused && this.time >= this.mission.duration) this.time = 0;
    this.paused = !this.paused;
    this.syncButtons();
  }

  private rebuild(): void {
    const p = this.o.store.get();
    this.shots = p.shots; this.takeoff = p.takeoff;
    this.mission = buildMission(p.shots, p.takeoff, p.flightSpeed);
    this.time = Math.min(this.time, this.mission.duration);
    const m = this.mission, pct = (v: number) => `${m.duration ? v / m.duration * 100 : 0}%`;
    this.range.max = String(m.duration);
    const approach = el('i', 'mission-approach'); approach.style.width = pct(m.approachEnd);
    approach.title = t('player.approachNote');
    this.ticks.replaceChildren(approach, ...m.arrivals.map(a => { const b = el('b'); b.style.left = pct(a); return b; }));
    this.show();
  }

  private show(): void {
    const m = this.mission; if (!m) return;
    const s = sampleMission(m, this.time);
    const shot = this.shots[s.index];
    const lens = getLens(getProfile(shot.profileId), s.lensIndex);
    applyDroneCamera(this.o.viewer, { ...s, gimbalPitch: s.pitch }, sensorHorizontalFovRad(lens.focal35));
    setSceneTime(this.o.viewer, new Date(Date.parse(this.shots[0].time) + this.time * 1000));
    const phaseKey = `${s.phase}:${s.index}`;
    if (s.phase === 'action' && phaseKey !== this.lastPhase) {
      this.o.stage.classList.remove('flash'); void this.o.stage.offsetWidth; this.o.stage.classList.add('flash');
    }
    this.lastPhase = phaseKey;
    this.status.replaceChildren(el('span', undefined, describeSample(s, m, this.time, this.shots)));
    if (s.recording) this.status.append(el('span', 'mission-rec', '● REC'));
    if (s.lensIndex !== 0) this.status.append(el('small', undefined, t('player.wideLens')));
    if (!this.scrubbing) this.range.value = String(this.time);
    this.clock.textContent = `${formatClock(this.time)} / ${formatClock(m.duration)}`;
    this.syncButtons();
    this.o.onSample(s);
  }

  private syncButtons(): void {
    this.playButton.textContent = this.paused ? '▶' : '⏸';
    this.playButton.setAttribute('aria-label', t(this.paused ? 'player.play' : 'player.pause'));
    this.rateButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(RATES[i] === this.rate)));
  }
}
