import type { ControlInput } from '../../engine/drone';

export type AxisControl = keyof ControlInput;
export const AXIS_CONTROLS: readonly AxisControl[] = ['up', 'yaw', 'forward', 'right', 'gimbal'];

/** The same codes the keyboard sends to ExploreMode.onAction. */
export const ACTION_CODES = ['KeyF', 'KeyL', 'KeyV', 'KeyG', 'KeyC', 'KeyM', 'KeyI'] as const;
export type ActionCode = (typeof ACTION_CODES)[number];

export type AxisBinding =
  | { kind: 'axis'; index: number; invert: boolean }
  | { kind: 'buttons'; positive: number; negative: number }
  | { kind: 'none' };

export interface GamepadMapping {
  version: 1;
  axes: Record<AxisControl, AxisBinding>;
  actions: Partial<Record<ActionCode, number>>;
}

/** Standard-mapping gamepad, DJI "Mode 2": left stick = yaw/throttle, right stick = roll/pitch, LB/RB = gimbal. */
export const DEFAULT_MAPPING: GamepadMapping = {
  version: 1,
  axes: {
    yaw: { kind: 'axis', index: 0, invert: false },
    // Stick Y axes point down.
    up: { kind: 'axis', index: 1, invert: true },
    right: { kind: 'axis', index: 2, invert: false },
    forward: { kind: 'axis', index: 3, invert: true },
    gimbal: { kind: 'buttons', positive: 5, negative: 4 },
  },
  actions: {},
};

export interface ButtonLike {
  pressed: boolean;
}

export function applyDeadzone(v: number, deadzone: number): number {
  const a = Math.abs(v);
  if (a < deadzone) return 0;
  return (Math.sign(v) * (a - deadzone)) / (1 - deadzone);
}

function readBinding(b: AxisBinding, axes: readonly number[], buttons: readonly ButtonLike[], deadzone: number): number {
  switch (b.kind) {
    case 'axis': {
      const v = applyDeadzone(axes[b.index] ?? 0, deadzone);
      // Avoid producing -0 for a centred stick.
      return b.invert && v !== 0 ? -v : v;
    }
    case 'buttons':
      return (buttons[b.positive]?.pressed ? 1 : 0) - (buttons[b.negative]?.pressed ? 1 : 0);
    case 'none':
      return 0;
  }
}

export function mappingToInput(
  mapping: GamepadMapping,
  axes: readonly number[],
  buttons: readonly ButtonLike[],
  deadzone = 0.12,
): ControlInput {
  const r = (c: AxisControl) => readBinding(mapping.axes[c], axes, buttons, deadzone);
  return { forward: r('forward'), right: r('right'), up: r('up'), yaw: r('yaw'), gimbal: r('gimbal') };
}

/** Indices of buttons held now that were not held in `prev`. */
export function pressedEdges(prev: readonly boolean[], buttons: readonly ButtonLike[]): number[] {
  const edges: number[] = [];
  buttons.forEach((b, i) => {
    if (b.pressed && !prev[i]) edges.push(i);
  });
  return edges;
}

export type DetectedInput = { kind: 'axis'; index: number; sign: 1 | -1 } | { kind: 'button'; index: number };

const DETECT_THRESHOLD = 0.6;

/**
 * What the player is pushing right now, compared with the resting axes captured beforehand
 * (triggers that rest at -1 would otherwise look permanently deflected). Axes win over buttons
 * because some pads report an analog trigger as both.
 */
export function detectInput(rest: readonly number[], axes: readonly number[], buttons: readonly ButtonLike[]): DetectedInput | null {
  let best: { index: number; delta: number } | null = null;
  axes.forEach((v, i) => {
    const delta = v - (rest[i] ?? 0);
    if (Math.abs(delta) > DETECT_THRESHOLD && (!best || Math.abs(delta) > Math.abs(best.delta))) best = { index: i, delta };
  });
  if (best) {
    const { index, delta } = best;
    return { kind: 'axis', index, sign: delta > 0 ? 1 : -1 };
  }
  const index = firstPressed(buttons);
  return index === null ? null : { kind: 'button', index };
}

export function firstPressed(buttons: readonly ButtonLike[]): number | null {
  const i = buttons.findIndex((b) => b.pressed);
  return i < 0 ? null : i;
}

/** Whether every axis has returned near its resting position and no button is held. */
export function isAtRest(rest: readonly number[], axes: readonly number[], buttons: readonly ButtonLike[]): boolean {
  return axes.every((v, i) => Math.abs(v - (rest[i] ?? 0)) < 0.2) && firstPressed(buttons) === null;
}

const usesButton = (b: AxisBinding, button: number) => b.kind === 'buttons' && (b.positive === button || b.negative === button);

/** Binds an action to a button, taking that button away from anything else so one press does one thing. */
export function assignAction(mapping: GamepadMapping, code: ActionCode, button: number): GamepadMapping {
  const actions: Partial<Record<ActionCode, number>> = {};
  for (const c of ACTION_CODES) if (c !== code && mapping.actions[c] !== undefined && mapping.actions[c] !== button) actions[c] = mapping.actions[c];
  actions[code] = button;
  return { ...mapping, axes: freeButton(mapping.axes, button), actions };
}

/** Binds a flight control, removing the same buttons from actions and other button-pair controls. */
export function assignAxis(mapping: GamepadMapping, control: AxisControl, binding: AxisBinding): GamepadMapping {
  let axes = mapping.axes;
  let actions = mapping.actions;
  if (binding.kind === 'buttons') {
    for (const button of [binding.positive, binding.negative]) {
      axes = freeButton(axes, button);
      actions = Object.fromEntries(Object.entries(actions).filter(([, b]) => b !== button));
    }
  }
  return { ...mapping, axes: { ...axes, [control]: binding }, actions };
}

function freeButton(axes: Record<AxisControl, AxisBinding>, button: number): Record<AxisControl, AxisBinding> {
  const next = { ...axes };
  for (const c of AXIS_CONTROLS) if (usesButton(next[c], button)) next[c] = { kind: 'none' };
  return next;
}

export function isDefaultMapping(m: GamepadMapping): boolean {
  return JSON.stringify(normalise(m)) === JSON.stringify(normalise(DEFAULT_MAPPING));
}

function normalise(m: GamepadMapping): unknown {
  return {
    axes: AXIS_CONTROLS.map((c) => m.axes[c]),
    actions: ACTION_CODES.map((c) => m.actions[c] ?? null),
  };
}

const isIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 64;

function parseBinding(v: unknown): AxisBinding | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  if (b.kind === 'none') return { kind: 'none' };
  if (b.kind === 'axis' && isIndex(b.index) && typeof b.invert === 'boolean') return { kind: 'axis', index: b.index, invert: b.invert };
  if (b.kind === 'buttons' && isIndex(b.positive) && isIndex(b.negative)) return { kind: 'buttons', positive: b.positive, negative: b.negative };
  return null;
}

/** Validates stored data; anything unexpected yields null so the caller can fall back to the default. */
export function parseMapping(v: unknown): GamepadMapping | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.version !== 1 || !o.axes || typeof o.axes !== 'object' || !o.actions || typeof o.actions !== 'object') return null;
  const axes = {} as Record<AxisControl, AxisBinding>;
  for (const c of AXIS_CONTROLS) {
    const b = parseBinding((o.axes as Record<string, unknown>)[c]);
    if (!b) return null;
    axes[c] = b;
  }
  const actions: Partial<Record<ActionCode, number>> = {};
  for (const [code, button] of Object.entries(o.actions as Record<string, unknown>)) {
    if (!(ACTION_CODES as readonly string[]).includes(code) || !isIndex(button)) return null;
    actions[code as ActionCode] = button;
  }
  return { version: 1, axes, actions };
}
