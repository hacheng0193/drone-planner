import { QUALITIES, type Quality } from '../engine/quality';
import { getLang, t, type Lang } from '../i18n';
import type { SourceStatus } from '../sources/sourceStatus';
import { el } from '../util/dom';
import { setIconLabel } from './icons';
import { attachPopover } from './popover';

export interface SettingsHandlers {
  quality: Quality;
  onQuality(quality: Quality): void;
  look: boolean;
  onLook(enabled: boolean): void;
  onLangChange(lang: Lang): void;
  onOpenTerms(): void;
}

/** One place for how the picture is drawn and where it comes from: quality, lighting, map source, language. */
export class SettingsMenu {
  readonly root = el('div', 'settings');
  private readonly sourceSwitch = el('div', 'source-switch segmented');

  constructor(h: SettingsHandlers) {
    const button = el('button', 'settings-toggle icon-button');
    button.type = 'button';
    button.title = t('settings.title');
    button.setAttribute('aria-label', t('settings.title'));
    setIconLabel(button, 'sliders');
    const panel = el('div', 'settings-panel popover');
    panel.id = 'settings-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('settings.title'));

    const quality = el('div', 'segmented');
    quality.setAttribute('role', 'group');
    quality.setAttribute('aria-label', t('settings.quality'));
    let current = h.quality;
    const qualityButtons = QUALITIES.map((q) => {
      const b = el('button', undefined, t(`quality.${q}`));
      b.type = 'button';
      b.dataset.quality = q;
      b.addEventListener('click', () => {
        b.blur();
        if (q === current) return;
        current = q;
        renderQuality();
        h.onQuality(q);
      });
      quality.append(b);
      return b;
    });
    const renderQuality = () => {
      for (const b of qualityButtons) {
        const active = b.dataset.quality === current;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    };
    renderQuality();

    let look = h.look;
    const lookSwitch = el('button', 'switch');
    lookSwitch.type = 'button';
    lookSwitch.setAttribute('role', 'switch');
    lookSwitch.setAttribute('aria-label', t('settings.look'));
    const renderLook = () => lookSwitch.setAttribute('aria-checked', String(look));
    lookSwitch.addEventListener('click', () => {
      look = !look;
      renderLook();
      h.onLook(look);
      lookSwitch.blur();
    });
    renderLook();

    this.sourceSwitch.setAttribute('role', 'group');
    this.sourceSwitch.setAttribute('aria-label', t('source.groupLabel'));

    const other: Lang = getLang() === 'en' ? 'zh-Hant' : 'en';
    const lang = el('button', 'lang-switch', t('lang.switchTo'));
    lang.type = 'button';
    lang.title = t('lang.switchTitle');
    lang.addEventListener('click', () => h.onLangChange(other));

    const terms = el('button', 'settings-terms', t('terms.open'));
    terms.type = 'button';
    terms.addEventListener('click', () => {
      // Close the menu first: the terms open over the whole page.
      button.click();
      h.onOpenTerms();
    });

    panel.append(
      this.section(t('settings.quality'), quality, t('settings.qualityNote')),
      this.row(t('settings.look'), lookSwitch, t('settings.lookNote')),
      this.section(t('source.groupLabel'), this.sourceSwitch),
      this.row(t('settings.language'), lang),
      el('p', 'settings-accuracy', t('topbar.accuracyNote')),
      terms,
    );
    this.root.append(button, panel);
    attachPopover(button, panel);
  }

  private section(title: string, control: HTMLElement, note?: string): HTMLElement {
    const s = el('section', 'settings-section');
    s.append(el('h3', undefined, title), control);
    if (note) s.append(el('p', 'settings-note', note));
    return s;
  }

  private row(title: string, control: HTMLElement, note?: string): HTMLElement {
    const s = el('section', 'settings-section settings-row');
    const text = el('div');
    text.append(el('h3', undefined, title));
    if (note) text.append(el('p', 'settings-note', note));
    s.append(text, control);
    return s;
  }

  /** Segmented map-source switch; unavailable sources stay visible with the reason. */
  setSources(statuses: readonly SourceStatus[], onPick: (id: string) => void, onUnavailable: (s: SourceStatus) => void): void {
    this.sourceSwitch.replaceChildren(
      ...statuses.map((s) => {
        const b = el('button', `src ${s.state}`, s.state === 'unavailable' ? `⚠ ${s.label}` : s.label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(s.state === 'active'));
        if (s.state === 'unavailable') {
          b.setAttribute('aria-disabled', 'true');
          b.title = t('source.unavailableTitle', { reason: s.reason ?? '' });
        } else {
          b.title = t(s.state === 'active' ? 'source.activeTitle' : 'source.switchTitle');
        }
        b.addEventListener('click', () => {
          b.blur();
          if (s.state === 'unavailable') onUnavailable(s);
          else if (s.state === 'available') onPick(s.id);
        });
        return b;
      }),
    );
  }
}
