import type { Shot } from '../state/project';
import { el } from '../util/dom';

export interface FilmstripHandlers {
  onCapture(): void;
  onSelect(shot: Shot): void;
  onDelete(id: string): void;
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
    const capture = el('button', 'film-capture', '⭐');
    capture.title = '收藏目前畫面(F)';
    capture.addEventListener('click', () => {
      capture.blur();
      this.h.onCapture();
    });
    const nodes: HTMLElement[] = [capture, ...shots.map((shot, i) => this.item(shot, i))];
    if (shots.length === 0) nodes.push(el('span', 'film-empty', '按 F 或 ⭐ 收藏目前畫面,之後可一鍵回到這個視角'));
    this.root.replaceChildren(...nodes);
  }

  private item(shot: Shot, index: number): HTMLElement {
    const wrap = el('div', 'film-item');
    const thumb = el('button', 'thumb');
    thumb.title = `收藏 #${index + 1} · 離地 ${shot.altAgl === null ? '--' : Math.round(shot.altAgl)} m`;
    if (shot.thumbnail) {
      const img = el('img');
      img.src = shot.thumbnail;
      img.alt = `收藏 ${index + 1}`;
      thumb.append(img);
    } else {
      // No picture (Google content is not stored): show the parameters that identify the view.
      thumb.classList.add('card');
      thumb.append(
        el('strong', undefined, `#${index + 1}`),
        el('span', undefined, `${shot.altAgl === null ? '--' : Math.round(shot.altAgl)} m`),
        el('span', undefined, `雲台 ${Math.round(shot.pitch)}°`),
      );
    }
    thumb.addEventListener('click', () => {
      thumb.blur();
      this.h.onSelect(shot);
    });
    const del = el('button', 'del', '×');
    del.title = '刪除';
    del.addEventListener('click', () => this.h.onDelete(shot.id));
    wrap.append(thumb, el('span', 'idx', String(index + 1)), del);
    return wrap;
  }
}
