import { dayPhaseSegments, lightPhase, sunEvents, sunPosition } from '../engine/sun';
import { timeZoneAt, utcToZoned, zonedToUtc, type LocalDateTime } from '../engine/time';
import { t } from '../i18n';
import { el } from '../util/dom';
import { formatMinutes, phaseLabel, phaseGradient } from './phases';

/** When the location changes: keep the absolute instant, or keep the local clock time. */
export type KeepTime = 'instant' | 'wallTime';

export interface ShadowControl {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

export class TimePanel {
  private readonly dateInput = el('input', 'tp-date');
  private readonly slider = el('input', 'tp-slider');
  private readonly clock = el('span', 'tp-clock');
  private readonly sun = el('span', 'tp-sun');
  private readonly events = el('span', 'tp-events');
  private lat = 0;
  private lon = 0;
  private tz = 'UTC';
  private local: LocalDateTime;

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
      this.local = { ...this.local, minutes: Number(this.slider.value) };
      this.emit();
    });
    // Give keyboard focus back to the flight controls once a mouse drag ends.
    this.slider.addEventListener('pointerup', () => this.slider.blur());

    const root = el('div', 'timepanel');
    const readout = el('div', 'tp-readout');
    readout.append(this.clock, this.sun, this.events);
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
    root.append(this.dateInput, this.slider, readout);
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
    this.local = utcToZoned(instant, this.tz);
    this.syncInputs();
    this.refreshTrack();
    this.emit();
  }

  getInstant(): Date {
    return zonedToUtc(this.local, this.tz);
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
  }

  private emit(): void {
    const instant = this.getInstant();
    const s = sunPosition(instant, this.lat, this.lon);
    // Show the wall time of the actual instant: inside a DST gap (e.g. 02:30 on spring-forward
    // day) the chosen slider time does not exist and resolves to 01:30 or 03:30.
    const shown = utcToZoned(instant, this.tz);
    this.clock.textContent = `${shown.date} ${formatMinutes(shown.minutes)}(${this.tz})`;
    this.sun.textContent = t('tp.sun', { az: Math.round(s.azimuthDeg), alt: Math.round(s.altitudeDeg), phase: phaseLabel(lightPhase(s.altitudeDeg)) });
    this.onChange(instant);
  }
}
