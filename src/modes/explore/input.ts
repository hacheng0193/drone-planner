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
