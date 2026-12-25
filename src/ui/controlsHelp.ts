import { t } from '../i18n';
import { el } from '../util/dom';
import { setIconLabel } from './icons';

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
        { keys: t('controls.dragKey'), action: t('controls.drag') },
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
  private readonly button = el('button', 'controls-toggle');
  private readonly panel = el('div', 'controls-panel popover');
  private gamepadCell: HTMLElement | null = null;
  private isGamepadCustom: () => boolean = () => false;

  constructor(parent: HTMLElement) {
    this.panel.hidden = true;
    this.panel.id = 'controls-panel';
    this.button.type = 'button';
    this.button.title = t('controls.button');
    this.button.setAttribute('aria-label', t('controls.button'));
    setIconLabel(this.button, 'keyboard', t('controls.short'));
    this.button.setAttribute('aria-controls', this.panel.id);
    this.button.setAttribute('aria-expanded', 'false');
    for (const group of controlGroups()) {
      const table = el('table');
      for (const row of group.rows) {
        const tr = el('tr');
        const td = el('td', undefined, row.action);
        if (row.keys === t('controls.gamepadKey')) this.gamepadCell = td;
        tr.append(el('th', undefined, row.keys), td);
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

  /** Adds the entry to the gamepad mapping dialog; `isCustom` tells whether the connected pad uses its own mapping. */
  addGamepadSetup(onOpen: () => void, isCustom: () => boolean): void {
    this.isGamepadCustom = isCustom;
    const button = el('button', 'gamepad-setup-open', t('gamepad.open'));
    button.type = 'button';
    button.addEventListener('click', () => {
      this.setOpen(false);
      onOpen();
    });
    this.panel.append(button);
  }

  open(): void {
    this.setOpen(true);
  }

  private setOpen(open: boolean): void {
    if (open && this.gamepadCell) this.gamepadCell.textContent = t(this.isGamepadCustom() ? 'controls.gamepadCustom' : 'controls.gamepad');
    this.panel.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
  }
}
