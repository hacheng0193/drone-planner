import { t } from '../i18n';
import { DRONE_PROFILES } from '../profiles/drones';
import type { SourceStatus } from '../sources/sourceStatus';
import { el } from '../util/dom';
import { ControlsHelp } from './controlsHelp';
import { LOGO_SVG, setIconLabel } from './icons';
import { SettingsMenu, type SettingsHandlers } from './settingsMenu';

const COFFEE_URL = 'https://www.buymeacoffee.com/hacisflying';

export class TopBar {
  readonly searchSlot = el('div', 'search-slot');
  readonly shareButton = el('button', 'share');
  readonly welcomeButton = el('button', 'welcome-help icon-button');
  readonly dockButton = el('button', 'dock-toggle');
  readonly projectsButton = el('button', 'projects-switch');
  readonly controlsHelp: ControlsHelp;
  /** Called with `true` for planning, `false` for flying. */
  onModeChange: (planning: boolean) => void = () => {};
  private readonly profileSelect = el('select', 'profile-select');
  private readonly lensLabel = el('span', 'lens');
  private readonly exploreButton = el('button', undefined, t('mode.explore'));
  private readonly planButton = el('button', undefined, t('mode.plan'));
  private readonly shotCount = el('span', 'badge');
  private readonly settings: SettingsMenu;

  constructor(parent: HTMLElement, profileId: string, onProfileChange: (id: string) => void, settings: SettingsHandlers) {
    for (const p of DRONE_PROFILES) {
      const option = el('option', undefined, p.name);
      option.value = p.id;
      this.profileSelect.append(option);
    }
    this.profileSelect.value = profileId;
    this.profileSelect.title = t('plan.profile');
    this.profileSelect.setAttribute('aria-label', t('plan.profile'));
    this.profileSelect.addEventListener('change', () => {
      onProfileChange(this.profileSelect.value);
      this.profileSelect.blur();
    });

    const brand = el('div', 'brand');
    brand.innerHTML = LOGO_SVG;
    brand.append(el('span', 'brand-name', t('app.title')));

    const mode = el('div', 'mode-switch segmented');
    mode.setAttribute('role', 'group');
    for (const [button, planning] of [[this.exploreButton, false], [this.planButton, true]] as const) {
      button.type = 'button';
      button.addEventListener('click', () => {
        button.blur();
        if (button.getAttribute('aria-pressed') !== 'true') this.onModeChange(planning);
      });
      mode.append(button);
    }
    this.setMode(false);

    this.projectsButton.type = 'button';
    this.projectsButton.title = t('projects.title');
    setIconLabel(this.projectsButton, 'folder', t('projects.title'));

    this.dockButton.type = 'button';
    this.dockButton.title = t('film.title');
    this.dockButton.setAttribute('aria-label', t('film.title'));
    this.dockButton.setAttribute('aria-controls', 'flight-dock');
    setIconLabel(this.dockButton, 'bookmark', t('film.title'));
    this.shotCount.hidden = true;
    this.dockButton.append(this.shotCount);

    this.settings = new SettingsMenu(settings);

    this.shareButton.type = 'button';
    this.shareButton.title = t('topbar.share');
    this.shareButton.setAttribute('aria-label', t('topbar.share'));
    setIconLabel(this.shareButton, 'link', t('topbar.shareShort'));

    this.welcomeButton.type = 'button';
    this.welcomeButton.title = t('welcome.helpTitle');
    this.welcomeButton.setAttribute('aria-label', t('welcome.helpTitle'));
    setIconLabel(this.welcomeButton, 'help');

    const coffee = el('a', 'coffee');
    setIconLabel(coffee, 'coffee', t('topbar.coffeeLabel'));
    coffee.href = COFFEE_URL;
    coffee.target = '_blank';
    coffee.rel = 'noopener noreferrer';
    coffee.title = t('topbar.coffee');
    coffee.setAttribute('aria-label', t('topbar.coffee'));

    const camera = el('div', 'camera-pick');
    camera.append(this.profileSelect, this.lensLabel);
    const helpSlot = el('div', 'help-slot');
    const root = el('header', 'topbar');
    root.append(brand, this.searchSlot, camera, mode, el('div', 'spacer'), this.dockButton, this.projectsButton, this.settings.root, helpSlot, this.welcomeButton, this.shareButton, coffee);
    this.controlsHelp = new ControlsHelp(helpSlot);
    parent.append(root);
  }

  setProfile(id: string): void {
    this.profileSelect.value = id;
  }

  setMode(planning: boolean): void {
    for (const [button, on] of [[this.exploreButton, !planning], [this.planButton, planning]] as const) {
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', String(on));
    }
  }

  /** While the planning view is still loading, neither mode can be picked. */
  setModeBusy(busy: boolean): void {
    this.exploreButton.disabled = busy;
    this.planButton.disabled = busy;
  }

  setShotCount(count: number): void {
    this.shotCount.textContent = String(count);
    this.shotCount.hidden = count === 0;
  }

  setSources(statuses: readonly SourceStatus[], onPick: (id: string) => void, onUnavailable: (s: SourceStatus) => void): void {
    this.settings.setSources(statuses, onPick, onUnavailable);
  }

  setLens(text: string): void {
    this.lensLabel.textContent = text;
  }
}
