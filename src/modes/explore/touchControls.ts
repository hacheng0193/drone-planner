import { NO_INPUT, type ControlInput } from '../../engine/drone';
import { t } from '../../i18n';
import { iconSvg, type IconName } from '../../ui/icons';
import { el } from '../../util/dom';
import { stickVector, touchToInput, type StickValue } from './touchMath';

const ZERO: StickValue = { x: 0, y: 0 };
const ICONS: Partial<Record<string, true>> = { camera: true, map: true, info: true, chevronUp: true, chevronDown: true, lock: true, unlock: true, turnLeft: true, turnRight: true };

/** Coarse pointers are touch screens; `?touch` forces the controls on for desktop testing. */
export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
}

/** On-screen dual sticks (DJI Mode 2) plus gimbal and shortcut buttons for phones and tablets. */
export class TouchControls {
  private left: StickValue = ZERO;
  private right: StickValue = ZERO;
  private gimbal = 0;
  private yawLocked = false;
  private readonly yawHeld = new Set<1 | -1>();
  private readonly resets: (() => void)[] = [];

  constructor(parent: HTMLElement, private readonly onAction: (code: string) => void) {
    const root = el('div', 'touch-controls');
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    const actions = el('div', 'touch-btns touch-actions');
    actions.append(this.actionButton('camera', 'KeyF', t('controls.save')), this.actionButton('C', 'KeyC', t('controls.speed')), this.actionButton('map', 'KeyM', t('controls.minimap')), this.actionButton('info', 'KeyI', t('controls.stats')));

    const gimbal = el('div', 'touch-btns touch-gimbal');
    gimbal.append(this.holdButton('chevronUp', 1, t('controls.gimbal')), this.holdButton('chevronDown', -1, t('controls.gimbal')));

    const leftPad = this.stick('touch-stick-left', (v) => (this.left = v), () => this.yawLocked);
    const yaw = el('div', 'touch-btns touch-yaw');
    const turnLeft = this.holdButton('turnLeft', -1, t('touch.turnLeft'), 'yaw');
    turnLeft.classList.add('touch-yaw-left');
    const turnRight = this.holdButton('turnRight', 1, t('touch.turnRight'), 'yaw');
    turnRight.classList.add('touch-yaw-right');
    const lock = this.button('unlock', t('touch.yawLock'));
    lock.classList.add('touch-yaw-lock');
    lock.setAttribute('aria-pressed', 'false');
    lock.addEventListener('click', () => {
      this.reset();
      this.yawLocked = !this.yawLocked;
      leftPad.classList.toggle('yaw-locked', this.yawLocked);
      lock.innerHTML = iconSvg(this.yawLocked ? 'lock' : 'unlock', 20);
      const label = t(this.yawLocked ? 'touch.yawUnlock' : 'touch.yawLock');
      lock.title = label;
      lock.setAttribute('aria-label', label);
      lock.setAttribute('aria-pressed', String(this.yawLocked));
      lock.blur();
    });
    yaw.append(turnLeft, lock, turnRight);

    root.append(
      el('div', 'touch-rotate', t('touch.rotate')),
      leftPad,
      this.stick('touch-stick-right', (v) => (this.right = v)),
      actions,
      gimbal,
      yaw,
    );
    parent.append(root);

    const releaseAll = () => this.reset();
    window.addEventListener('blur', releaseAll);
    window.addEventListener('resize', releaseAll);
    document.addEventListener('fullscreenchange', releaseAll);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAll();
    });
  }

  get input(): ControlInput {
    if (this.left === ZERO && this.right === ZERO && this.gimbal === 0 && this.yawHeld.size === 0) return NO_INPUT;
    const yawButtons = this.yawHeld.size === 0 ? undefined : Number(this.yawHeld.has(1)) - Number(this.yawHeld.has(-1));
    return touchToInput(this.left, this.right, this.gimbal, { yawLocked: this.yawLocked, yawButtons });
  }

  /** A changed viewport or mode must not keep a gesture flying behind another panel. */
  reset(): void {
    this.resets.forEach((r) => r());
  }

  private stick(className: string, set: (v: StickValue) => void, lockX: () => boolean = () => false): HTMLElement {
    const pad = el('div', `touch-stick ${className}`);
    const knob = el('div', 'touch-knob');
    pad.append(knob);
    let active: number | null = null;
    const move = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      const maxTravel = Math.max(1, (pad.clientWidth - knob.offsetWidth) / 2);
      let dx = e.clientX - (r.left + r.width / 2);
      if (lockX()) dx = 0;
      let dy = e.clientY - (r.top + r.height / 2);
      set(stickVector(dx, dy, maxTravel));
      const len = Math.hypot(dx, dy);
      if (len > maxTravel) {
        dx *= maxTravel / len;
        dy *= maxTravel / len;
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

  /** Held controls stop on release, cancellation, focus loss, or a viewport change. */
  private holdButton(label: string, direction: 1 | -1, title: string, axis: 'gimbal' | 'yaw' = 'gimbal'): HTMLButtonElement {
    const b = this.button(label, title);
    let active: number | null = null;
    const release = () => {
      active = null;
      b.classList.remove('down');
      if (axis === 'yaw') this.yawHeld.delete(direction);
      else if (this.gimbal === direction) this.gimbal = 0;
    };
    b.addEventListener('pointerdown', (e) => {
      if (active !== null) return;
      e.preventDefault();
      active = e.pointerId;
      b.setPointerCapture(e.pointerId);
      b.classList.add('down');
      if (axis === 'yaw') this.yawHeld.add(direction);
      else this.gimbal = direction;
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
    const b = el('button', 'touch-btn');
    // An icon where the set has one; otherwise the key's own letter.
    if (label in ICONS) b.innerHTML = iconSvg(label as IconName, 20);
    else b.textContent = label;
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    // Buttons must never keep focus: Space/Enter would then press them during keyboard flight.
    b.tabIndex = -1;
    return b;
  }
}
