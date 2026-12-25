import { dayPhaseSegments, LIGHT_MOMENTS, lightMoments, lightPhase, sunEvents, sunPosition, type LightMoment } from '../engine/sun';
import { timeZoneAt, utcToZoned, zonedToUtc, type LocalDateTime } from '../engine/time';
import { t } from '../i18n';
import { el } from '../util/dom';
import { setIconLabel } from './icons';
import { formatMinutes, phaseLabel, phaseGradient } from './phases';

/** When the location changes: keep the absolute instant, or keep the local clock time. */
export type KeepTime = 'instant' | 'wallTime';

export interface ShadowControl {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

/** Simulated minutes per real second while the day plays: sunrise to sunset in about ten seconds. */
const PLAY_MINUTES_PER_SECOND = 72;
const DAY_MINUTES = 1440;

export class TimePanel {
  private readonly dateInput = el('input', 'tp-date');
  private readonly slider = el('input', 'tp-slider');
  private readonly clock = el('span', 'tp-clock');
  private readonly zone = el('span', 'tp-zone');
  private readonly phase = el('span', 'tp-phase');
  private readonly sun = el('span', 'tp-sun');
  private readonly events = el('span', 'tp-events');
  private readonly playButton = el('button', 'tp-play');
  private readonly momentButtons = new Map<LightMoment, HTMLButtonElement>();
  private moments: Record<LightMoment, number | null> | null = null;
  private lat = 0;
  private lon = 0;
  private tz = 'UTC';
  private local: LocalDateTime;
  private playing = false;
  private playFrame = 0;
  private playLast = 0;
  private playCarry = 0;

  constructor(
    parent: HTMLElement,
    private readonly onChange: (instant: Date) => void,
    initial: Date,
    location: { lat: number; lon: number },
    shadowControl?: ShadowControl,
  ) {
    this.lat = location.lat;
    this.lon = location.lon;
    this.tz = timeZoneAt(location.lat, location.lon);
    this.local = utcToZoned(initial, this.tz);
    this.dateInput.type = 'date';
    Object.assign(this.slider, { type: 'range', min: '0', max: '1435', step: '5' });
    this.slider.setAttribute('aria-label', t('tp.shutterAria'));

    // Chrome fires change after each typed segment, so ignore half-typed years and keep focus
    // (the flight controls already ignore keys aimed at inputs).
    this.dateInput.addEventListener('change', () => {
      const m = /^(\d{4})-\d{2}-\d{2}$/.exec(this.dateInput.value);
      if (!m || Number(m[1]) < 1900) return;
      this.local = { ...this.local, date: this.dateInput.value };
      this.refreshTrack();
      this.emit();
    });
    this.slider.addEventListener('input', () => {
      this.stop();
      this.local = { ...this.local, minutes: Number(this.slider.value) };
      this.emit();
    });
    // Give keyboard focus back to the flight controls once a mouse drag ends.
    this.slider.addEventListener('pointerup', () => this.slider.blur());

    this.playButton.type = 'button';
    this.playButton.addEventListener('click', () => {
      this.playButton.blur();
      if (this.playing) this.stop();
      else this.play();
    });
    this.renderPlay();

    const moments = el('div', 'tp-moments');
    moments.setAttribute('role', 'group');
    moments.setAttribute('aria-label', t('tp.momentsAria'));
    for (const moment of LIGHT_MOMENTS) {
      const b = el('button', `tp-moment ${moment}`, t(`moment.${moment}`));
      b.type = 'button';
      b.addEventListener('click', () => {
        b.blur();
        const minutes = this.moments?.[moment];
        if (minutes !== null && minutes !== undefined) this.jumpTo(minutes);
      });
      this.momentButtons.set(moment, b);
      moments.append(b);
    }
    const now = el('button', 'tp-moment tp-now', t('tp.now'));
    now.type = 'button';
    now.title = t('tp.nowTitle');
    now.addEventListener('click', () => {
      now.blur();
      this.stop();
      this.setInstant(new Date());
    });
    moments.append(now);

    const root = el('div', 'timepanel');
    const track = el('div', 'tp-track');
    track.append(this.slider);
    const time = el('div', 'tp-time');
    time.append(this.clock, this.zone);
    const readout = el('div', 'tp-readout');
    readout.append(this.phase, this.sun, this.events);
    if (shadowControl) {
      const button = el('button', 'tp-shadows');
      button.type = 'button';
      let enabled = shadowControl.enabled;
      const render = () => {
        button.textContent = t(enabled ? 'tp.shadowsOn' : 'tp.shadowsOff');
        button.setAttribute('aria-pressed', String(enabled));
      };
      button.addEventListener('click', () => {
        enabled = !enabled;
        shadowControl.onChange(enabled);
        render();
        button.blur();
      });
      render();
      readout.append(button);
    }
    root.append(this.playButton, this.dateInput, track, time, moments, readout);
    parent.append(root);
    this.syncInputs();
    this.refreshTrack();
  }

  setLocation(lat: number, lon: number, keep: KeepTime): void {
    const instant = this.getInstant();
    this.lat = lat;
    this.lon = lon;
    this.tz = timeZoneAt(lat, lon);
    if (keep === 'instant') this.local = utcToZoned(instant, this.tz);
    this.syncInputs();
    this.refreshTrack();
    this.emit();
  }

  setInstant(instant: Date): void {
    this.stop();
    this.local = utcToZoned(instant, this.tz);
    this.syncInputs();
    this.refreshTrack();
    this.emit();
  }

  getInstant(): Date {
    return zonedToUtc(this.local, this.tz);
  }

  /** Runs the clock forward through the day so the light and shadows can be watched moving. */
  play(): void {
    if (this.playing) return;
    this.playing = true;
    this.playCarry = 0;
    this.playLast = performance.now();
    this.renderPlay();
    const step = (now: number) => {
      if (!this.playing) return;
      // A tab that was in the background must not jump hours ahead when it returns.
      const dt = Math.min(now - this.playLast, 250) / 1000;
      this.playLast = now;
      this.playCarry += dt * PLAY_MINUTES_PER_SECOND;
      const whole = Math.floor(this.playCarry);
      if (whole > 0) {
        this.playCarry -= whole;
        this.local = { ...this.local, minutes: (this.local.minutes + whole) % DAY_MINUTES };
        this.syncInputs();
        this.emit();
      }
      this.playFrame = requestAnimationFrame(step);
    };
    this.playFrame = requestAnimationFrame(step);
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.playFrame);
    this.renderPlay();
  }

  private renderPlay(): void {
    const label = t(this.playing ? 'tp.pause' : 'tp.play');
    setIconLabel(this.playButton, this.playing ? 'pause' : 'play', undefined, 16);
    this.playButton.title = label;
    this.playButton.setAttribute('aria-label', label);
    this.playButton.setAttribute('aria-pressed', String(this.playing));
  }

  private jumpTo(minutes: number): void {
    this.stop();
    this.local = { ...this.local, minutes };
    this.syncInputs();
    this.emit();
  }

  private syncInputs(): void {
    this.dateInput.value = this.local.date;
    this.slider.value = String(this.local.minutes - (this.local.minutes % 5));
  }

  private refreshTrack(): void {
    this.slider.style.background = phaseGradient(dayPhaseSegments(this.local.date, this.tz, this.lat, this.lon));
    const ev = sunEvents(this.local.date, this.tz, this.lat, this.lon);
    const fmt = (m: number | null) => (m === null ? '--' : formatMinutes(m));
    this.events.textContent = t('tp.events', { sunrise: fmt(ev.sunrise), sunset: fmt(ev.sunset) });
    this.moments = lightMoments(this.local.date, this.tz, this.lat, this.lon);
    for (const [moment, button] of this.momentButtons) {
      const minutes = this.moments[moment];
      button.disabled = minutes === null;
      button.title = minutes === null ? t('tp.momentNone') : t('tp.momentTitle', { name: t(`moment.${moment}`), time: formatMinutes(minutes) });
    }
  }

  private emit(): void {
    const instant = this.getInstant();
    const s = sunPosition(instant, this.lat, this.lon);
    // Show the wall time of the actual instant: inside a DST gap (e.g. 02:30 on spring-forward
    // day) the chosen slider time does not exist and resolves to 01:30 or 03:30.
    const shown = utcToZoned(instant, this.tz);
    this.clock.textContent = formatMinutes(shown.minutes);
    this.zone.textContent = this.tz;
    this.zone.title = `${shown.date} ${formatMinutes(shown.minutes)}(${this.tz})`;
    const phase = lightPhase(s.altitudeDeg);
    this.phase.textContent = phaseLabel(phase);
    this.phase.dataset.phase = phase;
    this.sun.textContent = t('tp.sun', { az: Math.round(s.azimuthDeg), alt: Math.round(s.altitudeDeg) });
    this.onChange(instant);
  }
}
