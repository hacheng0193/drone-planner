import { el } from '../util/dom';
import { isGoogleMapsShortLink, parseCoordinates } from './coords';
import { geocodeAddress, GeocodeError, type GeocodeResult } from './geocode';
import { toast } from './toast';

export class SearchBar {
  private readonly input = el('input');

  constructor(
    parent: HTMLElement,
    private readonly apiKey: string | undefined,
    private readonly onLocate: (r: GeocodeResult) => Promise<void>,
  ) {
    const form = el('form', 'search');
    this.input.type = 'search';
    this.input.placeholder = apiKey ? '搜尋地點、貼上座標或 Google Maps 網址' : '貼上座標或 Google Maps 網址';
    this.input.title = '可貼上:座標(25.0339, 121.5645)或 Google Maps 網頁上的完整網址';
    form.append(this.input);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit(this.input.value);
    });
    parent.append(form);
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
