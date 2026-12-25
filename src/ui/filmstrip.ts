import type { Shot } from '../state/project';
import { t } from '../i18n';
import { el } from '../util/dom';
import { setIconLabel } from './icons';

export interface FilmstripHandlers {
  onCapture(): void;
  onSelect(shot: Shot): void;
  onDelete(id: string): void;
  onPlan?(): void;
}

export class Filmstrip {
  private readonly root = el('div', 'filmstrip');
  private rendered: readonly Shot[] | null = null;

  constructor(
    parent: HTMLElement,
    private readonly h: FilmstripHandlers,
  ) {
    parent.append(this.root);
  }

  /** Re-renders only when the shots array itself changed (AppStore keeps the reference otherwise). */
  render(shots: readonly Shot[]): void {
    if (shots === this.rendered) return;
    this.rendered = shots;
    const capture = el('button', 'film-capture');
    capture.type = 'button';
    capture.title = t('film.captureTitle');
    capture.setAttribute('aria-label', t('film.captureTitle'));
    setIconLabel(capture, 'camera', t('film.capture'), 20);
    capture.addEventListener('click', () => {
      capture.blur();
      this.h.onCapture();
    });
    const nodes: HTMLElement[] = [capture, ...shots.map((shot, i) => this.item(shot, i))];
    if (this.h.onPlan && shots.length) {
      const plan = el('button', 'film-plan', t('plan.convert'));
      plan.type = 'button';
      plan.addEventListener('click', () => this.h.onPlan?.());
      nodes.push(plan);
    }
    if (shots.length === 0) nodes.push(el('span', 'film-empty', t('film.empty')));
    this.root.replaceChildren(...nodes);
  }

  private item(shot: Shot, index: number): HTMLElement {
    const wrap = el('div', 'film-item');
    const thumb = el('button', 'thumb');
    thumb.title = t('film.thumbTitle', { n: index + 1, alt: shot.altAgl === null ? '--' : Math.round(shot.altAgl) });
    if (shot.thumbnail) {
      const img = el('img');
      img.src = shot.thumbnail;
      img.alt = t('film.thumbAlt', { n: index + 1 });
      thumb.append(img);
    } else {
      // No picture (Google content is not stored): show the parameters that identify the view.
      thumb.classList.add('card');
      thumb.append(
        el('strong', undefined, `#${index + 1}`),
        el('span', undefined, `${shot.altAgl === null ? '--' : Math.round(shot.altAgl)} m`),
        el('span', undefined, t('film.gimbal', { deg: Math.round(shot.pitch) })),
      );
    }
    thumb.addEventListener('click', () => {
      thumb.blur();
      this.h.onSelect(shot);
    });
    const del = el('button', 'del', '×');
    del.title = t('film.delete');
    del.setAttribute('aria-label', t('film.delete'));
    del.addEventListener('click', () => this.h.onDelete(shot.id));
    wrap.append(thumb, el('span', 'idx', String(index + 1)), del);
    return wrap;
  }
}
