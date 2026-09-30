import { DRONE_PROFILES } from '../profiles/drones';
import type { SourceStatus } from '../sources/sourceStatus';
import { el } from '../util/dom';
import { ControlsHelp } from './controlsHelp';

const ACCURACY_NOTE = '預覽僅供參考:3D 模型有數公尺誤差,樹木與新建物可能缺漏,陰影不含雲量與天氣。起飛前請確認當地法規與禁航區。';

export class TopBar {
  readonly searchSlot = el('div', 'search-slot');
  readonly shareButton = el('button', 'share', '複製分享連結');
  private readonly profileSelect = el('select');
  private readonly lensLabel = el('span', 'lens');
  private readonly sourceSwitch = el('div', 'source-switch');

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
    root.append(el('div', 'brand', '空拍預演'), this.searchSlot, this.profileSelect, this.lensLabel, el('div', 'spacer'), this.sourceSwitch, info, this.shareButton);
    // The help sits right after the info icon so both "how do I…" affordances are together.
    const helpSlot = el('div');
    info.after(helpSlot);
    new ControlsHelp(helpSlot);
    parent.append(root);
  }

  setProfile(id: string): void {
    this.profileSelect.value = id;
  }

  /** Segmented map-source switch; unavailable sources stay visible with the reason. */
  setSources(statuses: readonly SourceStatus[], onPick: (id: string) => void, onUnavailable: (s: SourceStatus) => void): void {
    this.sourceSwitch.setAttribute('role', 'group');
    this.sourceSwitch.setAttribute('aria-label', '3D 地圖來源');
    this.sourceSwitch.replaceChildren(
      ...statuses.map((s) => {
        const b = el('button', `src ${s.state}`, s.state === 'unavailable' ? `⚠ ${s.label}` : s.label);
        b.setAttribute('aria-pressed', String(s.state === 'active'));
        if (s.state === 'unavailable') {
          b.setAttribute('aria-disabled', 'true');
          b.title = `無法使用:${s.reason ?? ''}`;
        } else {
          b.title = s.state === 'active' ? '目前使用中' : '切換到這個來源(會重新載入頁面)';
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
