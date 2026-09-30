import { el } from '../util/dom';

export interface ControlRow {
  keys: string;
  action: string;
}

export interface ControlGroup {
  title: string;
  rows: ControlRow[];
}

export const CONTROL_GROUPS: ControlGroup[] = [
  {
    title: '左搖桿(WASD)',
    rows: [
      { keys: 'W / S', action: '上升 / 下降' },
      { keys: 'A / D', action: '左轉 / 右轉' },
    ],
  },
  {
    title: '右搖桿(方向鍵)',
    rows: [
      { keys: '↑ / ↓', action: '前進 / 後退' },
      { keys: '← / →', action: '左移 / 右移' },
    ],
  },
  {
    title: '雲台與相機',
    rows: [
      { keys: 'Q / E、滾輪', action: '雲台上仰 / 下壓' },
      { keys: 'L', action: '切換鏡頭(多鏡頭機型)' },
      { keys: 'V', action: '切換 16:9 / 4:3' },
      { keys: 'G', action: '三分構圖格線' },
    ],
  },
  {
    title: '其他',
    rows: [
      { keys: 'F', action: '收藏目前畫面' },
      { keys: 'C', action: '速度模式 C / N / S' },
      { keys: 'M', action: '顯示 / 隱藏小地圖' },
      { keys: '手把', action: '同 DJI 美國手;LB / RB 控制雲台' },
    ],
  },
];

/** A button that expands a panel listing every control, so nobody has to memorise the fading hint. */
export class ControlsHelp {
  private readonly button = el('button', 'controls-toggle', '⌨ 操作說明');
  private readonly panel = el('div', 'controls-panel');

  constructor(parent: HTMLElement) {
    this.panel.hidden = true;
    this.panel.id = 'controls-panel';
    this.button.setAttribute('aria-controls', this.panel.id);
    this.button.setAttribute('aria-expanded', 'false');
    for (const group of CONTROL_GROUPS) {
      const table = el('table');
      for (const row of group.rows) {
        const tr = el('tr');
        tr.append(el('th', undefined, row.keys), el('td', undefined, row.action));
        table.append(tr);
      }
      this.panel.append(el('h3', undefined, group.title), table);
    }
    this.button.addEventListener('click', () => {
      this.setOpen(this.panel.hidden);
      this.button.blur();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.setOpen(false);
    });
    const wrap = el('div', 'controls-help');
    wrap.append(this.button, this.panel);
    parent.append(wrap);
  }

  private setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
  }
}
