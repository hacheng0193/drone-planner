import { DRONE_PROFILES } from '../profiles/drones';
import { el } from '../util/dom';

const ACCURACY_NOTE = '預覽僅供參考:3D 模型有數公尺誤差,樹木與新建物可能缺漏,陰影不含雲量與天氣。起飛前請確認當地法規與禁航區。';

export class TopBar {
  readonly searchSlot = el('div', 'search-slot');
  readonly shareButton = el('button', 'share', '複製分享連結');
  private readonly profileSelect = el('select');
  private readonly lensLabel = el('span', 'lens');

  constructor(parent: HTMLElement, profileId: string, onProfileChange: (id: string) => void) {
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
    const info = el('span', 'info', 'ⓘ 準確度');
    info.title = ACCURACY_NOTE;
    const root = el('header', 'topbar');
    root.append(el('div', 'brand', '空拍預演'), this.searchSlot, this.profileSelect, this.lensLabel, el('div', 'spacer'), info, this.shareButton);
    parent.append(root);
  }

  setProfile(id: string): void {
    this.profileSelect.value = id;
  }

  setLens(text: string): void {
    this.lensLabel.textContent = text;
  }
}
