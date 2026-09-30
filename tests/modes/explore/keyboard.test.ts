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
