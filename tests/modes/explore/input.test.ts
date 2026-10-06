import { describe, expect, it } from 'vitest';
import { DEFAULT_MAPPING, mappingToInput } from '../../../src/modes/explore/gamepadMapping';
import { combineInputs, isTypingTarget, keysToInput } from '../../../src/modes/explore/input';

const gamepadToInput = (axes: number[], buttons: { pressed: boolean }[]) => mappingToInput(DEFAULT_MAPPING, axes, buttons);

describe('control input', () => {
  it('maps keys to axes', () => {
    // WASD = left stick (throttle/yaw), arrows = right stick (pitch/roll), like DJI Mode 2.
    expect(keysToInput(new Set(['KeyW', 'KeyD']))).toEqual({ forward: 0, right: 0, up: 1, yaw: 1, gimbal: 0 });
    expect(keysToInput(new Set(['KeyS'])).up).toBe(-1);
    expect(keysToInput(new Set(['KeyA'])).yaw).toBe(-1);
    expect(keysToInput(new Set(['ArrowUp', 'ArrowRight']))).toEqual({ forward: 1, right: 1, up: 0, yaw: 0, gimbal: 0 });
    expect(keysToInput(new Set(['ArrowUp', 'ArrowDown'])).forward).toBe(0);
    expect(keysToInput(new Set(['ArrowLeft'])).right).toBe(-1);
    expect(keysToInput(new Set(['KeyQ'])).gimbal).toBe(1);
    expect(keysToInput(new Set(['KeyE'])).gimbal).toBe(-1);
  });

  it('maps a standard gamepad in Mode 2 with a deadzone', () => {
    const axes = [0, -1, 0, -0.05];
    const r = gamepadToInput(axes, []);
    expect(r.up).toBe(1);
    expect(r.forward).toBe(0);
    expect(gamepadToInput([0, 0, 0, -0.56], []).forward).toBeCloseTo(0.5, 6);
    const buttons = Array.from({ length: 6 }, (_, i) => ({ pressed: i === 5 }));
    expect(gamepadToInput([0, 0, 0, 0], buttons).gimbal).toBe(1);
  });

  it('combines sources and clamps to [-1, 1]', () => {
    const a = { forward: 1, right: 0, up: 0, yaw: -1, gimbal: 0 };
    const b = { forward: 0.5, right: 0.3, up: 0, yaw: -0.5, gimbal: 0 };
    expect(combineInputs(a, b)).toEqual({ forward: 1, right: 0.3, up: 0, yaw: -1, gimbal: 0 });
  });

  it('detects typing targets so keys do not fly the drone', () => {
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true);
    // A closed <select> keeps focus after picking the same option; it must not swallow flight keys.
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(false);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV' })).toBe(false);
    expect(isTypingTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
