import { el } from '../util/dom';
import { isGoogleMapsShortLink, parseCoordinates } from './coords';
import { geocodeAddress, GeocodeError, type GeocodeResult } from './geocode';
import { toast } from './toast';

// Per-device display setting (like the preferred scene source), so it lives outside ProjectStore.
const HELP_HIDDEN_KEY = 'dp:searchHelpHidden';

function readHelpHidden(): boolean {
  try {
    return window.localStorage.getItem(HELP_HIDDEN_KEY) === '1';
  } catch {
    return false;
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
    this.input.placeholder = apiKey ? '搜尋地點或貼上 Google Maps 完整網址' : '貼上 Google Maps 完整網址或座標';
    this.input.title = '可貼上:座標(25.0339, 121.5645)或 Google Maps 網頁上的完整網址';
    form.append(this.input);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit(this.input.value);
    });
    const help = el('div', 'search-help');
    const body = el('div', 'search-help-body');
    body.id = 'search-help-body';
    const maps = el('a', undefined, '前往 Google 地圖搜尋地點');
    maps.href = 'https://www.google.com/maps';
    maps.target = '_blank';
    maps.rel = 'noopener noreferrer';
    const steps = el('ol');
    steps.append(
      el('li', undefined, '在 Google 地圖搜尋並開啟要去的地點。'),
      el('li', undefined, '複製瀏覽器網址列的完整網址；網址需帶有經緯度（例如 @25.03,121.56 或 !3d25.03!4d121.56）。'),
      el('li', undefined, '貼到上方搜尋框並按 Enter。請勿使用「分享」產生的短網址。'),
    );
    body.append(maps, steps);
    const helpToggle = el('button', 'search-help-toggle');
    helpToggle.type = 'button';
    helpToggle.setAttribute('aria-controls', body.id);
    const renderHelp = () => {
      helpToggle.textContent = body.hidden ? '顯示介紹' : '隱藏介紹';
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
    help.append(body, helpToggle);
    parent.append(form, help);
  }

  private async submit(query: string): Promise<void> {
    if (!query.trim()) return;
    this.input.blur();
    if (isGoogleMapsShortLink(query)) {
      toast('分享短網址不含座標:請先在瀏覽器開啟這個連結,再複製網址列上的完整網址貼上', 'warn', 10000);
      return;
    }
    try {
      const result = await this.resolve(query);
      if (!result) {
        toast('找不到這個地點', 'warn');
        return;
      }
      await this.onLocate(result);
    } catch (e) {
      if (e instanceof GeocodeError && e.status === 'REQUEST_DENIED') {
        toast('地址搜尋需要在 Google Cloud 啟用 Geocoding API;也可以直接貼上座標', 'warn', 8000);
      } else {
        toast(`搜尋失敗:${(e as Error).message}`, 'warn');
      }
    }
  }

  private async resolve(query: string): Promise<GeocodeResult | null> {
    const coords = parseCoordinates(query);
    if (coords) return { ...coords, label: `${coords.lat}, ${coords.lon}` };
    if (!this.apiKey) {
      toast('未設定 Google 金鑰,請直接輸入座標', 'warn');
      return null;
    }
    return geocodeAddress(query, this.apiKey);
  }
}
