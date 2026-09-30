import type { ControlInput } from '../../engine/drone';

const axis = (pressed: ReadonlySet<string>, positive: string[], negative: string[]) =>
  (positive.some((c) => pressed.has(c)) ? 1 : 0) - (negative.some((c) => pressed.has(c)) ? 1 : 0);

export function keysToInput(pressed: ReadonlySet<string>): ControlInput {
  return {
    // Left stick
    up: axis(pressed, ['KeyW'], ['KeyS']),
    yaw: axis(pressed, ['KeyD'], ['KeyA']),
    // Right stick
    forward: axis(pressed, ['ArrowUp'], ['ArrowDown']),
    right: axis(pressed, ['ArrowRight'], ['ArrowLeft']),
    // Gimbal dial
    gimbal: axis(pressed, ['KeyQ'], ['KeyE']),
  };
}

function applyDeadzone(v: number, deadzone: number): number {
  const a = Math.abs(v);
  if (a < deadzone) return 0;
  return (Math.sign(v) * (a - deadzone)) / (1 - deadzone);
}

/** Standard-mapping gamepad, DJI "Mode 2": left stick = yaw/throttle, right stick = roll/pitch. */
export function gamepadToInput(
  axes: readonly number[],
  buttons: readonly { pressed: boolean }[],
  deadzone = 0.12,
): ControlInput {
  const a = (i: number) => applyDeadzone(axes[i] ?? 0, deadzone);
  const b = (i: number) => (buttons[i]?.pressed ? 1 : 0);
  // Stick Y axes point down; avoid producing -0 for a centered stick.
  const inv = (v: number) => (v === 0 ? 0 : -v);
  return {
    yaw: a(0),
    up: inv(a(1)),
    right: a(2),
    forward: inv(a(3)),
    gimbal: b(5) - b(4),
  };
}

const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));

export function combineInputs(a: ControlInput, b: ControlInput): ControlInput {
  return {
    forward: clampUnit(a.forward + b.forward),
    right: clampUnit(a.right + b.right),
    up: clampUnit(a.up + b.up),
    yaw: clampUnit(a.yaw + b.yaw),
    gimbal: clampUnit(a.gimbal + b.gimbal),
  };
}

export interface TypingTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

// <select> is deliberately absent: a closed dropdown keeps focus after a same-value pick and
// would otherwise swallow flight keys; the keyboard controller also blocks its arrow-key changes.
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA']);

export function isTypingTarget(target: TypingTargetLike | null): boolean {
  if (!target) return false;
  return target.isContentEditable === true || TYPING_TAGS.has(target.tagName ?? '');
}
