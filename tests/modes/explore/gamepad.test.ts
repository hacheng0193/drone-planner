import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_INPUT } from '../../../src/engine/drone';
import { GamepadController } from '../../../src/modes/explore/gamepad';
import { assignAction, DEFAULT_MAPPING } from '../../../src/modes/explore/gamepadMapping';
import { writeMapping } from '../../../src/modes/explore/gamepadMappingStore';
import { MemoryStorage } from '../../helpers/memoryStorage';

interface FakePad { id: string; connected: boolean; axes: number[]; buttons: { pressed: boolean }[] }

function fakePad(id = 'Pad A'): FakePad {
  return { id, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 8 }, () => ({ pressed: false })) };
}

function install(pads: (FakePad | null)[]) {
  vi.stubGlobal('navigator', { getGamepads: () => pads });
}

afterEach(() => vi.unstubAllGlobals());

describe('GamepadController', () => {
  it('flies with the stored mapping for the connected model', () => {
    const storage = new MemoryStorage();
    writeMapping(storage, 'Pad A', { ...DEFAULT_MAPPING, axes: { ...DEFAULT_MAPPING.axes, up: { kind: 'axis', index: 3, invert: false } } });
    const pad = fakePad();
    pad.axes[3] = 1;
    install([null, pad as unknown as FakePad]);
    const c = new GamepadController(storage, () => {});
    expect(c.poll().up).toBe(1);
    expect(c.connectedPad()?.id).toBe('Pad A');
  });

  it('fires bound actions once per press and not while suspended', () => {
    const storage = new MemoryStorage();
    writeMapping(storage, 'Pad A', assignAction(DEFAULT_MAPPING, 'KeyF', 0));
    const pad = fakePad();
    install([pad]);
    const onAction = vi.fn();
    const c = new GamepadController(storage, onAction);
    pad.buttons[0].pressed = true;
    c.poll();
    c.poll();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith('KeyF');
    pad.buttons[0].pressed = false;
    c.poll();
    c.setSuspended(true);
    pad.buttons[0].pressed = true;
    pad.axes[1] = -1;
    expect(c.poll()).toEqual(NO_INPUT);
    // Still held when the setup closes: must not fire then either.
    c.setSuspended(false);
    c.poll();
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('picks up a changed mapping after reload()', () => {
    const storage = new MemoryStorage();
    const pad = fakePad();
    install([pad]);
    const c = new GamepadController(storage, () => {});
    expect(c.mapping()).toEqual(DEFAULT_MAPPING);
    writeMapping(storage, 'Pad A', assignAction(DEFAULT_MAPPING, 'KeyG', 2));
    c.reload();
    expect(c.mapping()?.actions.KeyG).toBe(2);
  });

  it('returns no input without a gamepad', () => {
    install([]);
    expect(new GamepadController(new MemoryStorage(), () => {}).poll()).toEqual(NO_INPUT);
  });
});
