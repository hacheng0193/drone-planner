import { t } from '../i18n';
import { el } from '../util/dom';

export interface ControlRow {
  keys: string;
  action: string;
}

export interface ControlGroup {
  title: string;
  rows: ControlRow[];
}

export function controlGroups(): ControlGroup[] {
  return [
    {
      title: t('controls.leftStick'),
      rows: [
        { keys: 'W / S', action: t('controls.upDown') },
        { keys: 'A / D', action: t('controls.turn') },
      ],
    },
    {
      title: t('controls.rightStick'),
      rows: [
        { keys: '↑ / ↓', action: t('controls.fwdBack') },
        { keys: '← / →', action: t('controls.strafe') },
      ],
    },
    {
      title: t('controls.gimbalCamera'),
      rows: [
        { keys: t('controls.gimbalKeys'), action: t('controls.gimbal') },
        { keys: 'L', action: t('controls.lens') },
        { keys: 'V', action: t('controls.aspect') },
        { keys: 'G', action: t('controls.grid') },
      ],
    },
    {
      title: t('controls.other'),
      rows: [
        { keys: 'F', action: t('controls.save') },
        { keys: 'C', action: t('controls.speed') },
        { keys: 'M', action: t('controls.minimap') },
        { keys: 'I', action: t('controls.stats') },
        { keys: t('controls.gamepadKey'), action: t('controls.gamepad') },
      ],
    },
  ];
}

/** A button that expands a panel listing every control, so nobody has to memorise the fading hint. */
export class ControlsHelp {
  private readonly button = el('button', 'controls-toggle', t('controls.button'));
  private readonly panel = el('div', 'controls-panel');

  constructor(parent: HTMLElement) {
    this.panel.hidden = true;
    this.panel.id = 'controls-panel';
    this.button.dataset.short = t('controls.short');
    this.button.setAttribute('aria-controls', this.panel.id);
    this.button.setAttribute('aria-expanded', 'false');
    for (const group of controlGroups()) {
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

  open(): void {
    this.setOpen(true);
  }

  private setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
  }
}
