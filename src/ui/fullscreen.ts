import { t } from '../i18n';
import { el } from '../util/dom';
import { setIconLabel } from './icons';

/** Keep the scene and its controls together, with a page-filling fallback for mobile Safari. */
export class FlightFullscreen {
  private readonly button = el('button', 'flight-fullscreen-toggle');
  private active = false;
  private native = false;
  private pending = false;

  constructor(private readonly app: HTMLElement, parent: HTMLElement, private readonly onChange: () => void) {
    this.button.type = 'button';
    this.button.addEventListener('click', () => {
      this.button.blur();
      void this.toggle();
    });
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === app) {
        this.native = true;
        this.setActive(true);
      } else if (this.native) {
        this.native = false;
        this.setActive(false);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.active && !this.native) this.setActive(false);
    });
    parent.append(this.button);
    this.render();
  }

  private async toggle(): Promise<void> {
    if (this.pending) return;
    this.pending = true;
    try {
      if (this.active) {
        if (document.fullscreenElement === this.app) await document.exitFullscreen();
        this.native = false;
        this.setActive(false);
      } else {
        if (this.app.requestFullscreen) {
          try {
            await this.app.requestFullscreen({ navigationUI: 'hide' });
            this.native = document.fullscreenElement === this.app;
          } catch {
            // Unsupported or denied: the control still opens the immersive page view.
          }
        }
        this.setActive(true);
      }
    } catch {
      // An unsuccessful exit must leave the exit button available.
    } finally {
      this.pending = false;
    }
  }

  private setActive(active: boolean): void {
    this.active = active;
    this.app.classList.toggle('flight-fullscreen', active);
    this.render();
    this.onChange();
  }

  private render(): void {
    const label = t(this.active ? 'flight.exitFullscreen' : 'flight.fullscreen');
    setIconLabel(this.button, this.active ? 'compress' : 'expand', undefined, 20);
    this.button.title = label;
    this.button.setAttribute('aria-label', label);
    this.button.setAttribute('aria-pressed', String(this.active));
  }
}
