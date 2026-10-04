// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { KeyboardController } from '../../../src/modes/explore/keyboard';

const key = (type: 'keydown' | 'keyup', code: string, extra: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...extra }));

describe('KeyboardController', () => {
  it('tracks held flight keys', () => {
    const k = new KeyboardController(document.createElement('div'), vi.fn());
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    expect([...k.pressed].sort()).toEqual(['ArrowUp', 'KeyW']);
    key('keyup', 'KeyW');
    expect([...k.pressed]).toEqual(['ArrowUp']);
    key('keyup', 'ArrowUp');
  });

  it('releases everything when Cmd is pressed (macOS drops keyups while Meta is down)', () => {
    const k = new KeyboardController(document.createElement('div'), vi.fn());
    key('keydown', 'KeyW');
    key('keydown', 'MetaLeft', { metaKey: true });
    // W released while Cmd held: no keyup arrives on macOS.
    key('keyup', 'MetaLeft');
    expect(k.pressed.size).toBe(0);
  });
});

describe('KeyboardController with a focused <select>', () => {
  it('still flies and stops the arrow keys from changing the selection', () => {
    const k = new KeyboardController(document.createElement('div'), vi.fn());
    const select = document.createElement('select');
    document.body.append(select);
    select.focus();
    const down = new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true, cancelable: true });
    select.dispatchEvent(down);
    expect(k.pressed.has('ArrowDown')).toBe(true);
    expect(down.defaultPrevented).toBe(true);
    select.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowDown', bubbles: true, cancelable: true }));
  });
});

describe('KeyboardController mode isolation', () => {
  it('drops held movement and wheel input while planning, then resumes fresh', () => {
    const stage = document.createElement('div');
    const actions = vi.fn();
    const keyboard = new KeyboardController(stage, actions);
    key('keydown', 'KeyW');
    stage.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    keyboard.setEnabled(false);
    key('keydown', 'KeyF');
    key('keydown', 'ArrowUp');
    stage.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    expect(keyboard.pressed.size).toBe(0);
    expect(keyboard.consumeWheelDegrees()).toBe(0);
    expect(actions).not.toHaveBeenCalled();
    keyboard.setEnabled(true);
    key('keydown', 'KeyW');
    expect(keyboard.pressed.has('KeyW')).toBe(true);
    key('keyup', 'KeyW');
  });
});
