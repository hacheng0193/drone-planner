import { t, type MessageKey } from '../i18n';
import {
  ACTION_CODES,
  AXIS_CONTROLS,
  assignAction,
  assignAxis,
  detectInput,
  firstPressed,
  isAtRest,
  type ActionCode,
  type AxisBinding,
  type AxisControl,
  type GamepadMapping,
} from '../modes/explore/gamepadMapping';
import { resetMapping, writeMapping } from '../modes/explore/gamepadMappingStore';
import { el } from '../util/dom';

export const ACTION_LABELS: Record<ActionCode, MessageKey> = {
  KeyF: 'controls.save',
  KeyL: 'controls.lens',
  KeyV: 'controls.aspect',
  KeyG: 'controls.grid',
  KeyC: 'controls.speed',
  KeyM: 'controls.minimap',
  KeyI: 'controls.stats',
};

const axisLabel = (c: AxisControl, dir: 'pos' | 'neg') => t(`gamepad.${c}.${dir}` as MessageKey);

/** What the dialog needs from GamepadController. */
export interface GamepadSource {
  connectedPad(): Pick<Gamepad, 'id' | 'axes' | 'buttons'> | null;
  mapping(): GamepadMapping | null;
  reload(): void;
  setSuspended(suspended: boolean): void;
}

type Step = { type: 'axis'; control: AxisControl } | { type: 'action'; code: ActionCode };
const STEPS: Step[] = [
  ...AXIS_CONTROLS.map((control): Step => ({ type: 'axis', control })),
  ...ACTION_CODES.map((code): Step => ({ type: 'action', code })),
];

type Phase = 'release' | 'listen' | 'opposite';

export function describeBinding(b: AxisBinding): string {
  switch (b.kind) {
    case 'axis':
      return t(b.invert ? 'gamepad.axisInverted' : 'gamepad.axis', { n: b.index });
    case 'buttons':
      return `${t('gamepad.button', { n: b.positive })} / ${t('gamepad.button', { n: b.negative })}`;
    case 'none':
      return t('gamepad.unbound');
  }
}

/** Dialog that shows the current gamepad mapping and walks the player through rebinding it one control at a time. */
export class GamepadSetup {
  private readonly dialog = el('dialog', 'project-dialog gamepad-dialog');
  private readonly body = el('div');
  private readonly status = el('p', 'gamepad-status');
  private padId: string | null = null;
  private draft: GamepadMapping | null = null;
  private step = -1;
  private phase: Phase = 'release';
  private positive = -1;
  private rest: number[] = [];
  private frame = 0;

  constructor(
    parent: HTMLElement,
    private readonly source: GamepadSource,
    private readonly storage: Pick<Storage, 'setItem' | 'removeItem'>,
  ) {
    this.status.setAttribute('role', 'status');
    this.dialog.setAttribute('aria-labelledby', 'gamepad-title');
    const title = el('h2', undefined, t('gamepad.title'));
    title.id = 'gamepad-title';
    this.dialog.append(title, this.body, this.status);
    this.dialog.addEventListener('close', () => {
      cancelAnimationFrame(this.frame);
      this.step = -1;
      this.draft = null;
      this.source.setSuspended(false);
    });
    parent.append(this.dialog);
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  show(): void {
    this.status.textContent = '';
    this.step = -1;
    this.draft = null;
    this.source.setSuspended(true);
    if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
    else this.dialog.open = true;
    this.render();
    const loop = () => {
      this.tick();
      if (this.dialog.open) this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  close(): void {
    this.dialog.close();
  }

  /** Reads the gamepad once; driven by requestAnimationFrame while the dialog is open. */
  tick(): void {
    const pad = this.source.connectedPad();
    if (this.step < 0 || !this.draft) {
      if ((pad?.id ?? null) !== this.padId) this.render();
      return;
    }
    if (!pad || pad.id !== this.padId) {
      this.cancelWizard();
      return;
    }
    const step = STEPS[this.step];
    const axes = [...pad.axes];
    if (this.phase === 'release') {
      if (isAtRest(this.rest, axes, pad.buttons)) {
        this.phase = 'listen';
        this.render();
      }
      return;
    }
    if (this.phase === 'opposite' && step.type === 'axis') {
      const negative = pad.buttons.findIndex((b, i) => b.pressed && i !== this.positive);
      if (negative >= 0) {
        this.draft = assignAxis(this.draft, step.control, { kind: 'buttons', positive: this.positive, negative });
        this.advance();
      }
      return;
    }
    if (step.type === 'axis') {
      const d = detectInput(this.rest, axes, pad.buttons);
      if (d?.kind === 'axis') {
        this.draft = assignAxis(this.draft, step.control, { kind: 'axis', index: d.index, invert: d.sign < 0 });
        this.advance();
      } else if (d?.kind === 'button') {
        this.positive = d.index;
        this.phase = 'opposite';
        this.render();
      }
    } else {
      const button = firstPressed(pad.buttons);
      if (button !== null) {
        this.draft = assignAction(this.draft, step.code, button);
        this.advance();
      }
    }
  }

  private startWizard(): void {
    const pad = this.source.connectedPad();
    const mapping = this.source.mapping();
    if (!pad || !mapping) return;
    this.padId = pad.id;
    this.draft = mapping;
    // Captured while the player is reaching for the mouse, so the sticks are at rest.
    this.rest = [...pad.axes];
    this.step = 0;
    this.phase = 'release';
    this.status.textContent = '';
    this.render();
  }

  private advance(): void {
    this.step++;
    this.phase = 'release';
    if (this.step >= STEPS.length) {
      writeMapping(this.storage, this.padId!, this.draft!);
      this.source.reload();
      this.step = -1;
      this.draft = null;
      this.status.textContent = t('gamepad.saved');
    }
    this.render();
  }

  private unbindCurrent(): void {
    const step = STEPS[this.step];
    if (step.type === 'axis') this.draft = assignAxis(this.draft!, step.control, { kind: 'none' });
    else {
      const actions = { ...this.draft!.actions };
      delete actions[step.code];
      this.draft = { ...this.draft!, actions };
    }
    this.advance();
  }

  private cancelWizard(): void {
    this.step = -1;
    this.draft = null;
    this.render();
  }

  private button(text: MessageKey, action: () => void, className?: string): HTMLButtonElement {
    const b = el('button', className, t(text));
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  private render(): void {
    this.body.replaceChildren();
    if (this.step >= 0 && this.draft) this.renderStep();
    else this.renderOverview();
  }

  private renderOverview(): void {
    const pad = this.source.connectedPad();
    const mapping = this.source.mapping();
    this.padId = pad?.id ?? null;
    if (!pad || !mapping) {
      this.body.append(el('p', undefined, t('gamepad.none')), this.button('gamepad.close', () => this.close()));
      return;
    }
    const table = el('table', 'gamepad-table');
    const row = (label: string, value: string) => {
      const tr = el('tr');
      tr.append(el('th', undefined, label), el('td', undefined, value));
      table.append(tr);
    };
    for (const c of AXIS_CONTROLS) row(`${axisLabel(c, 'pos')} / ${axisLabel(c, 'neg')}`, describeBinding(mapping.axes[c]));
    for (const code of ACTION_CODES) {
      const b = mapping.actions[code];
      row(t(ACTION_LABELS[code]), b === undefined ? t('gamepad.unbound') : t('gamepad.button', { n: b }));
    }
    const tools = el('div', 'plan-tools');
    tools.append(
      this.button('gamepad.start', () => this.startWizard(), 'gamepad-start'),
      this.button('gamepad.reset', () => {
        resetMapping(this.storage, pad.id);
        this.source.reload();
        this.status.textContent = t('gamepad.resetDone');
        this.render();
      }, 'gamepad-reset'),
      this.button('gamepad.close', () => this.close()),
    );
    this.body.append(el('p', 'gamepad-device', t('gamepad.device', { name: pad.id })), el('p', 'gamepad-note', t('gamepad.note')), table, tools);
  }

  private renderStep(): void {
    const step = STEPS[this.step];
    let prompt: string;
    if (this.phase === 'release') prompt = t('gamepad.release');
    else if (step.type === 'action') prompt = t('gamepad.pressAction', { action: t(ACTION_LABELS[step.code]) });
    else if (this.phase === 'opposite') prompt = t('gamepad.pressOpposite', { action: axisLabel(step.control, 'neg') });
    else prompt = t('gamepad.pushAxis', { action: axisLabel(step.control, 'pos') });
    const current = step.type === 'axis'
      ? describeBinding(this.draft!.axes[step.control])
      : this.draft!.actions[step.code] === undefined ? t('gamepad.unbound') : t('gamepad.button', { n: this.draft!.actions[step.code]! });
    const tools = el('div', 'plan-tools');
    tools.append(
      this.button('gamepad.skip', () => this.advance(), 'gamepad-skip'),
      this.button('gamepad.unbind', () => this.unbindCurrent(), 'gamepad-unbind'),
      this.button('gamepad.cancel', () => this.cancelWizard(), 'gamepad-cancel'),
    );
    this.body.append(
      el('p', 'gamepad-progress', t('gamepad.step', { n: this.step + 1, total: STEPS.length })),
      el('p', 'gamepad-prompt', prompt),
      el('p', 'gamepad-current', `${t('gamepad.current')}${current}`),
      tools,
    );
  }
}
