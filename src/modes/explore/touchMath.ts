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

/** DJI Mode 2, with a gentler touch-only yaw curve and separate fine-turn controls. */
export function touchToInput(
  left: StickValue,
  right: StickValue,
  gimbal: number,
  options: { yawLocked?: boolean; yawButtons?: number } = {},
): ControlInput {
  // A small sideways nudge should adjust framing rather than spin the camera.
  // Buttons take priority, including zero when both directions are held.
  const yaw = options.yawButtons !== undefined
    ? Math.max(-1, Math.min(1, options.yawButtons)) * 0.12
    : options.yawLocked ? 0 : left.x * Math.abs(left.x) * 0.35;
  return { yaw, up: left.y, right: right.x, forward: right.y, gimbal };
}
