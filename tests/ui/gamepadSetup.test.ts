// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { DEFAULT_MAPPING, type GamepadMapping } from '../../src/modes/explore/gamepadMapping';
import { readMapping, writeMapping } from '../../src/modes/explore/gamepadMappingStore';
import { GamepadSetup, type GamepadSource } from '../../src/ui/gamepadSetup';
import { MemoryStorage } from '../helpers/memoryStorage';

function setup(stored?: GamepadMapping) {
  const storage = new MemoryStorage();
  if (stored) writeMapping(storage, 'Pad A', stored);
  const pad = { id: 'Pad A', axes: [0, 0, 0, 0, -1], buttons: Array.from({ length: 12 }, () => ({ pressed: false, touched: false, value: 0 })) };
  let connected = true;
  let suspended = false;
  let reloads = 0;
  const source: GamepadSource = {
    connectedPad: () => (connected ? (pad as unknown as Gamepad) : null),
    mapping: () => (connected ? readMapping(storage, pad.id) : null),
    reload: () => { reloads++; },
    setSuspended: (s) => { suspended = s; },
  };
  const parent = document.createElement('div');
  document.body.append(parent);
  const dialog = new GamepadSetup(parent, source, storage);
  const q = <T extends HTMLElement>(sel: string) => parent.querySelector<T>(sel)!;
  const text = () => parent.textContent ?? '';
  /** Simulates the player doing something for one frame, then letting go for one frame. */
  const act = (change: () => void) => {
    change();
    dialog.tick();
    pad.axes = [0, 0, 0, 0, -1];
    for (const b of pad.buttons) b.pressed = false;
    dialog.tick();
  };
  return {
    storage, pad, dialog, q, text, act,
    get suspended() { return suspended; },
    get reloads() { return reloads; },
    disconnect: () => { connected = false; },
  };
}

describe('GamepadSetup', () => {
  it('asks for a gamepad when none is connected', () => {
    const s = setup();
    s.disconnect();
    s.dialog.show();
    expect(s.text()).toContain('尚未偵測到手把');
  });

  it('shows the current mapping and suspends flight while open', () => {
    const s = setup();
    s.dialog.show();
    expect(s.suspended).toBe(true);
    expect(s.text()).toContain('Pad A');
    expect(s.text()).toContain('軸 1(反向)');
    expect(s.text()).toContain('按鍵 5 / 按鍵 4');
    s.dialog.close();
    expect(s.suspended).toBe(false);
  });

  it('walks through every control and saves the result for that model', () => {
    const s = setup();
    s.dialog.show();
    s.q<HTMLButtonElement>('.gamepad-start').click();
    expect(s.text()).toContain('第 1 / 12 項');
    s.dialog.tick(); // at rest → listening
    expect(s.q('.gamepad-prompt').textContent).toContain('上升');
    s.act(() => { s.pad.axes[1] = 1; }); // climb = axis 1 pushed positive
    s.act(() => { s.pad.axes[0] = -1; }); // yaw right = axis 0 pushed negative
    s.act(() => { s.pad.axes[3] = -0.9; }); // forward
    s.q<HTMLButtonElement>('.gamepad-skip').click(); // right: keep
    s.dialog.tick();
    // Gimbal on two buttons: first the "up" button, then the opposite one.
    s.pad.buttons[6].pressed = true;
    s.dialog.tick();
    expect(s.q('.gamepad-prompt').textContent).toContain('雲台下壓');
    s.act(() => { s.pad.buttons[7].pressed = true; });
    s.act(() => { s.pad.buttons[0].pressed = true; }); // save shot
    s.act(() => { s.pad.buttons[0].pressed = true; }); // lens takes button 0 from "save shot"
    for (let i = 0; i < 5; i++) {
      s.q<HTMLButtonElement>('.gamepad-skip').click();
      s.dialog.tick();
    }
    expect(s.text()).toContain('已儲存設定');
    expect(s.reloads).toBe(1);
    const saved = readMapping(s.storage, 'Pad A');
    expect(saved.axes).toEqual({
      up: { kind: 'axis', index: 1, invert: false },
      yaw: { kind: 'axis', index: 0, invert: true },
      forward: { kind: 'axis', index: 3, invert: true },
      right: DEFAULT_MAPPING.axes.right,
      gimbal: { kind: 'buttons', positive: 6, negative: 7 },
    });
    expect(saved.actions).toEqual({ KeyL: 0 });
  });

  it('measures axes against their resting position', () => {
    const s = setup();
    s.dialog.show();
    s.q<HTMLButtonElement>('.gamepad-start').click();
    s.dialog.tick();
    // A trigger resting at -1 is not a deflection; pushing it is.
    s.act(() => { s.pad.axes[4] = 0.5; });
    expect(s.q('.gamepad-progress').textContent).toContain('第 2 / 12 項');
  });

  it('keeps the stored mapping when cancelled', () => {
    const s = setup();
    s.dialog.show();
    s.q<HTMLButtonElement>('.gamepad-start').click();
    s.dialog.tick();
    s.act(() => { s.pad.axes[2] = 1; });
    s.q<HTMLButtonElement>('.gamepad-cancel').click();
    expect(s.q('.gamepad-start')).toBeTruthy();
    expect(s.storage.getItem('dp:gamepadMap:Pad A')).toBeNull();
  });

  it('unbinds a control and restores the default', () => {
    const s = setup();
    s.dialog.show();
    s.q<HTMLButtonElement>('.gamepad-start').click();
    s.q<HTMLButtonElement>('.gamepad-unbind').click();
    for (let i = 0; i < 11; i++) s.q<HTMLButtonElement>('.gamepad-skip').click();
    expect(readMapping(s.storage, 'Pad A').axes.up).toEqual({ kind: 'none' });
    s.q<HTMLButtonElement>('.gamepad-reset').click();
    expect(readMapping(s.storage, 'Pad A')).toEqual(DEFAULT_MAPPING);
    expect(s.text()).toContain('已恢復預設');
  });
});
