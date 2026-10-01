import type { ControlInput } from '../../engine/drone';

export interface StickValue {
  x: number;
  y: number;
}

const axis = (offset: number, maxDist: number, deadzone: number): number => {
  const v = Math.max(-1, Math.min(1, offset / maxDist));
  const a = Math.abs(v);
  // Avoids -0 for a centred stick.
  return a < deadzone ? 0 : (Math.sign(v) * (a - deadzone)) / (1 - deadzone);
};

/** Knob offset from the stick centre in screen pixels (y grows downward) → axes in [-1, 1], up positive. */
export function stickVector(dx: number, dy: number, maxDist: number, deadzone = 0.12): StickValue {
  const y = axis(dy, maxDist, deadzone);
  return { x: axis(dx, maxDist, deadzone), y: y === 0 ? 0 : -y };
}

/** DJI "Mode 2": left stick = throttle/yaw, right stick = pitch/roll. */
export function touchToInput(left: StickValue, right: StickValue, gimbal: number): ControlInput {
  return { yaw: left.x, up: left.y, right: right.x, forward: right.y, gimbal };
}
