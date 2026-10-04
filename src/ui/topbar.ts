import { getLang, t, type Lang } from '../i18n';
import { DRONE_PROFILES } from '../profiles/drones';
import type { SourceStatus } from '../sources/sourceStatus';
import { el } from '../util/dom';
import { ControlsHelp } from './controlsHelp';

const COFFEE_URL = 'https://www.buymeacoffee.com/hacisflying';

export class TopBar {
  readonly searchSlot = el('div', 'search-slot');
  readonly shareButton = el('button', 'share', t('topbar.share'));
  readonly welcomeButton = el('button', 'welcome-help', '?');
  readonly dockButton = el('button', 'dock-toggle', '◷');
  readonly modeButton = el('button', 'mode-switch', t('mode.plan'));
  readonly projectsButton = el('button', 'projects-switch', t('projects.title'));
  controlsHelp!: ControlsHelp;
  private readonly profileSelect = el('select');
  private readonly lensLabel = el('span', 'lens');
  private readonly sourceSwitch = el('div', 'source-switch');

  constructor(parent: HTMLElement, profileId: string, onProfileChange: (id: string) => void, onLangChange: (lang: Lang) => void) {
    this.shareButton.dataset.short = t('topbar.shareShort');
    for (const p of DRONE_PROFILES) {
      const option = el('option', undefined, p.name);
      option.value = p.id;
      this.profileSelect.append(option);
    }
    this.profileSelect.value = profileId;
    this.profileSelect.addEventListener('change', () => {
      onProfileChange(this.profileSelect.value);
      this.profileSelect.blur();
    });
    const info = el('span', 'info', t('topbar.accuracy'));
    info.title = t('topbar.accuracyNote');
    const other: Lang = getLang() === 'en' ? 'zh-Hant' : 'en';
    const langButton = el('button', 'lang-switch', t('lang.switchTo'));
    langButton.dataset.short = other === 'en' ? 'EN' : '中';
    langButton.title = t('lang.switchTitle');
    langButton.addEventListener('click', () => onLangChange(other));
    const coffee = el('a', 'coffee');
    coffee.append(el('span', 'coffee-icon', '☕'), el('span', 'coffee-label', t('topbar.coffeeLabel')));
    coffee.href = COFFEE_URL;
    coffee.target = '_blank';
    coffee.rel = 'noopener noreferrer';
    coffee.title = t('topbar.coffee');
    coffee.setAttribute('aria-label', t('topbar.coffee'));
    const root = el('header', 'topbar');
    this.dockButton.type = 'button';
    this.dockButton.title = t('touch.dockOpen');
    this.dockButton.setAttribute('aria-label', t('touch.dockOpen'));
    this.dockButton.setAttribute('aria-controls', 'flight-dock');
    root.append(el('div', 'brand', t('app.title')), this.searchSlot, this.profileSelect, this.lensLabel, this.modeButton, el('div', 'spacer'), this.sourceSwitch, info, langButton, this.shareButton, coffee);
    // The help sits right after the info icon so both "how do I…" affordances are together.
    const helpSlot = el('div');
    info.after(helpSlot);
    this.controlsHelp = new ControlsHelp(helpSlot);
    this.welcomeButton.title = t('welcome.helpTitle');
    this.welcomeButton.setAttribute('aria-label', t('welcome.helpTitle'));
    helpSlot.after(this.welcomeButton);
    parent.append(root);
    this.modeButton.after(this.projectsButton);
    this.profileSelect.after(this.dockButton);
  }

  setProfile(id: string): void {
    this.profileSelect.value = id;
  }

  /** Segmented map-source switch; unavailable sources stay visible with the reason. */
  setSources(statuses: readonly SourceStatus[], onPick: (id: string) => void, onUnavailable: (s: SourceStatus) => void): void {
    this.sourceSwitch.setAttribute('role', 'group');
    this.sourceSwitch.setAttribute('aria-label', t('source.groupLabel'));
    this.sourceSwitch.replaceChildren(
      ...statuses.map((s) => {
        const b = el('button', `src ${s.state}`, s.state === 'unavailable' ? `⚠ ${s.label}` : s.label);
        b.dataset.short = s.id === 'google-ion' ? 'Google' : s.id === 'osm' ? 'OSM' : s.label;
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

  setLens(text: string): void {
    this.lensLabel.textContent = text;
  }
}
