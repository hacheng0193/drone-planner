import { t } from '../i18n';
import { el } from '../util/dom';
import { isGoogleMapsShortLink, parseCoordinates } from './coords';
import { geocodeAddress, GeocodeError, type GeocodeResult } from './geocode';
import { toast } from './toast';

// Per-device display setting (like the preferred scene source), so it lives outside ProjectStore.
const HELP_HIDDEN_KEY = 'dp:searchHelpHidden';

function readHelpHidden(): boolean {
  try {
    return window.localStorage.getItem(HELP_HIDDEN_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeHelpHidden(hidden: boolean): void {
  try {
    window.localStorage.setItem(HELP_HIDDEN_KEY, hidden ? '1' : '0');
  } catch {
    // Forgetting the choice only means the help shows again next time.
  }
}

export class SearchBar {
  private readonly input = el('input');

  constructor(
    parent: HTMLElement,
    private readonly apiKey: string | undefined,
    private readonly onLocate: (r: GeocodeResult) => Promise<void>,
  ) {
    const form = el('form', 'search');
    this.input.type = 'search';
    this.input.placeholder = t(apiKey ? 'search.placeholderKey' : 'search.placeholderNoKey');
    this.input.title = t('search.title');
    form.append(this.input);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit(this.input.value);
    });
    const help = el('div', 'search-help');
    const body = el('div', 'search-help-body');
    body.id = 'search-help-body';
    const maps = el('a', undefined, t('search.helpLink'));
    maps.href = 'https://www.google.com/maps';
    maps.target = '_blank';
    maps.rel = 'noopener noreferrer';
    const steps = el('ol');
    steps.append(
      el('li', undefined, t('search.step1')),
      el('li', undefined, t('search.step2')),
      el('li', undefined, t('search.step3')),
    );
    body.append(maps, steps);
    const helpToggle = el('button', 'search-help-toggle');
    helpToggle.type = 'button';
    helpToggle.setAttribute('aria-controls', body.id);
    const renderHelp = () => {
      helpToggle.textContent = t(body.hidden ? 'search.showHelp' : 'search.hideHelp');
      helpToggle.setAttribute('aria-expanded', String(!body.hidden));
    };
    body.hidden = readHelpHidden();
    renderHelp();
    helpToggle.addEventListener('click', () => {
      body.hidden = !body.hidden;
      writeHelpHidden(body.hidden);
      renderHelp();
      helpToggle.blur();
    });
    help.append(body);
    form.append(helpToggle);
    parent.append(form, help);
  }

  private async submit(query: string): Promise<void> {
    if (!query.trim()) return;
    this.input.blur();
    if (isGoogleMapsShortLink(query)) {
      toast(t('search.shortLink'), 'warn', 10000);
      return;
    }
    try {
      const result = await this.resolve(query);
      if (!result) {
        toast(t('search.notFound'), 'warn');
        return;
      }
      await this.onLocate(result);
    } catch (e) {
      if (e instanceof GeocodeError && e.status === 'REQUEST_DENIED') {
        toast(t('search.geocodingDenied'), 'warn', 8000);
      } else {
        toast(t('search.failed', { message: (e as Error).message }), 'warn');
      }
    }
  }

  private async resolve(query: string): Promise<GeocodeResult | null> {
    const coords = parseCoordinates(query);
    if (coords) return { ...coords, label: `${coords.lat}, ${coords.lon}` };
    if (!this.apiKey) {
      toast(t('search.noKey'), 'warn');
      return null;
    }
    return geocodeAddress(query, this.apiKey);
  }
}
