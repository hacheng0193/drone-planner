import { getLang, t } from '../i18n';
import type { KeyValueStorage } from '../storage/LocalProjectStore';
import { readFlag, writeFlag } from '../storage/safeStorage';
import { el } from '../util/dom';
import { attachBeam } from './beam';
import { PLACES, type Place } from './places';

const SEEN_KEY = 'dp:welcomeSeen';

/** First visit only, and never over a shared view link (the visitor came for that view). */
export function shouldShowWelcome(storage: Pick<KeyValueStorage, 'getItem'>, hash: string): boolean {
  return !readFlag(storage, SEEN_KEY, false) && !hash.startsWith('#');
}

export function markWelcomeSeen(storage: Pick<KeyValueStorage, 'setItem'>): void {
  writeFlag(storage, SEEN_KEY, true);
}

export interface WelcomeHandlers {
  onPickPlace: (place: Place) => void;
  onOpenControls: () => void;
  onClose: () => void;
}

/** Intro card: what the site does, the basic keys, and one-click example locations. */
export class Welcome {
  private readonly root = el('div', 'welcome');

  constructor(parent: HTMLElement, private readonly h: WelcomeHandlers) {
    this.root.hidden = true;
    const card = el('div', 'welcome-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'welcome-title');
    const title = el('h2', undefined, t('welcome.title'));
    title.id = 'welcome-title';
    const tips = el('ul', 'welcome-tips');
    tips.append(el('li', undefined, t('welcome.tip1')), el('li', undefined, t('welcome.tip2')), el('li', undefined, t('welcome.tip3')));
    const controls = el('button', 'welcome-controls', t('welcome.allControls'));
    controls.type = 'button';
    controls.addEventListener('click', () => {
      this.hide();
      h.onOpenControls();
    });
    const places = el('div', 'welcome-places');
    for (const place of PLACES) {
      const b = el('button', undefined, getLang() === 'en' ? place.en : place.zh);
      b.type = 'button';
      b.addEventListener('click', () => {
        this.hide();
        h.onPickPlace(place);
      });
      places.append(b);
    }
    const start = el('button', 'welcome-start', t('welcome.start'));
    start.type = 'button';
    start.addEventListener('click', () => this.hide());
    // The one button that starts everything: a light breathes inside its edge.
    attachBeam(start, 'pulse', true);
    card.append(title, el('p', undefined, t('welcome.intro')), tips, controls, el('p', 'welcome-places-title', t('welcome.placesTitle')), places, start);
    this.root.append(card);
    parent.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.root.hidden) this.hide();
    });
  }

  show(): void {
    this.root.hidden = false;
    this.root.querySelector<HTMLButtonElement>('.welcome-start')?.focus();
  }

  private hide(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.h.onClose();
  }
}
