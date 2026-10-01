import { NO_INPUT, type ControlInput } from '../../engine/drone';
import { t } from '../../i18n';
import { el } from '../../util/dom';
import { stickVector, touchToInput, type StickValue } from './touchMath';

const ZERO: StickValue = { x: 0, y: 0 };
/** Knob travel from the pad centre, in px; matches the 120 px pad and 52 px knob in styles.css. */
const MAX_TRAVEL = 40;

/** Coarse pointers are touch screens; `?touch` forces the controls on for desktop testing. */
export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
}

/** On-screen dual sticks (DJI Mode 2) plus gimbal and shortcut buttons for phones and tablets. */
export class TouchControls {
  private left: StickValue = ZERO;
  private right: StickValue = ZERO;
  private gimbal = 0;
  private readonly resets: (() => void)[] = [];

  constructor(parent: HTMLElement, private readonly onAction: (code: string) => void) {
    const root = el('div', 'touch-controls');
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    const actions = el('div', 'touch-btns touch-actions');
    actions.append(this.actionButton('📷', 'KeyF', t('controls.save')), this.actionButton('C', 'KeyC', t('controls.speed')), this.actionButton('🗺', 'KeyM', t('controls.minimap')), this.actionButton('ⓘ', 'KeyI', t('controls.stats')));

    const gimbal = el('div', 'touch-btns touch-gimbal');
    gimbal.append(this.holdButton('▲', 1, t('controls.gimbal')), this.holdButton('▼', -1, t('controls.gimbal')));

    root.append(
      el('div', 'touch-rotate', t('touch.rotate')),
      this.stick('touch-stick-left', (v) => (this.left = v)),
      this.stick('touch-stick-right', (v) => (this.right = v)),
      actions,
      gimbal,
    );
    parent.append(root);

    const releaseAll = () => this.resets.forEach((r) => r());
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAll();
    });
  }

  get input(): ControlInput {
    return this.left === ZERO && this.right === ZERO && this.gimbal === 0 ? NO_INPUT : touchToInput(this.left, this.right, this.gimbal);
  }

  private stick(className: string, set: (v: StickValue) => void): HTMLElement {
    const pad = el('div', `touch-stick ${className}`);
    const knob = el('div', 'touch-knob');
    pad.append(knob);
    let active: number | null = null;
    const move = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      set(stickVector(dx, dy, MAX_TRAVEL));
      const len = Math.hypot(dx, dy);
      if (len > MAX_TRAVEL) {
        dx *= MAX_TRAVEL / len;
        dy *= MAX_TRAVEL / len;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const release = () => {
      active = null;
      knob.style.transform = '';
      set(ZERO);
    };
    pad.addEventListener('pointerdown', (e) => {
      if (active !== null) return;
      e.preventDefault();
      active = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      move(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === active) move(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      pad.addEventListener(type, (e) => {
        if (e.pointerId === active) release();
      });
    }
    this.resets.push(release);
    return pad;
  }

  private actionButton(label: string, code: string, title: string): HTMLButtonElement {
    const b = this.button(label, title);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAction(code);
    });
    return b;
  }

  /** Gimbal is a held dial: tilts while pressed. */
  private holdButton(label: string, direction: 1 | -1, title: string): HTMLButtonElement {
    const b = this.button(label, title);
    let active: number | null = null;
    const release = () => {
      active = null;
      b.classList.remove('down');
      if (this.gimbal === direction) this.gimbal = 0;
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      active = e.pointerId;
      b.setPointerCapture(e.pointerId);
      b.classList.add('down');
      this.gimbal = direction;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      b.addEventListener(type, (e) => {
        if (e.pointerId === active) release();
      });
    }
    this.resets.push(release);
    return b;
  }

  private button(label: string, title: string): HTMLButtonElement {
    const b = el('button', 'touch-btn', label);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    // Buttons must never keep focus: Space/Enter would then press them during keyboard flight.
    b.tabIndex = -1;
    return b;
  }
}
