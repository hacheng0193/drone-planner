import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAPPING,
  assignAction,
  detectInput,
  isDefaultMapping,
  mappingToInput,
  parseMapping,
  pressedEdges,
  type GamepadMapping,
} from '../../../src/modes/explore/gamepadMapping';

const btn = (...pressed: number[]) => Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) }));

describe('mappingToInput', () => {
  it('reproduces the built-in Mode 2 layout by default', () => {
    const r = mappingToInput(DEFAULT_MAPPING, [0.5, -1, 0.05, 0.3], btn(5));
    expect(r.yaw).toBeCloseTo((0.5 - 0.12) / 0.88, 6);
    expect(r.up).toBe(1);
    expect(r.right).toBe(0);
    expect(r.forward).toBeCloseTo(-(0.3 - 0.12) / 0.88, 6);
    expect(r.gimbal).toBe(1);
    expect(Object.is(mappingToInput(DEFAULT_MAPPING, [0, 0, 0, 0], []).up, 0)).toBe(true);
  });

  it('follows a custom mapping with inverted axes, button pairs and unbound controls', () => {
    const m: GamepadMapping = {
      ...DEFAULT_MAPPING,
      axes: {
        forward: { kind: 'axis', index: 1, invert: true },
        right: { kind: 'axis', index: 0, invert: false },
        up: { kind: 'buttons', positive: 0, negative: 1 },
        yaw: { kind: 'none' },
        gimbal: { kind: 'axis', index: 4, invert: false },
      },
    };
    const r = mappingToInput(m, [1, 1, 0, 0, 1], btn(1));
    expect(r).toEqual({ forward: -1, right: 1, up: -1, yaw: 0, gimbal: 1 });
  });

  it('treats a missing axis or button as centred', () => {
    const m: GamepadMapping = { ...DEFAULT_MAPPING, axes: { ...DEFAULT_MAPPING.axes, yaw: { kind: 'axis', index: 9, invert: false } } };
    expect(mappingToInput(m, [], []).yaw).toBe(0);
  });
});

describe('pressedEdges', () => {
  it('reports only buttons that went down since the previous frame', () => {
    expect(pressedEdges([false, true, false], btn(1, 2))).toEqual([2]);
    expect(pressedEdges([], btn(0))).toEqual([0]);
    expect(pressedEdges([true], btn(0))).toEqual([]);
  });
});

describe('detectInput', () => {
  const rest = [0, 0, -1, 0];
  it('detects a deflected axis and its direction relative to the resting position', () => {
    expect(detectInput(rest, [0, -0.9, -1, 0], btn())).toEqual({ kind: 'axis', index: 1, sign: -1 });
    // A trigger resting at -1 pushed to +0.2 still counts as a positive move.
    expect(detectInput(rest, [0, 0, 0.2, 0], btn())).toEqual({ kind: 'axis', index: 2, sign: 1 });
  });

  it('detects a pressed button', () => {
    expect(detectInput(rest, rest, btn(7))).toEqual({ kind: 'button', index: 7 });
  });

  it('ignores small drift', () => {
    expect(detectInput(rest, [0.3, -0.2, -0.7, 0.1], btn())).toBeNull();
  });
});

describe('assignAction', () => {
  it('moves a button away from any other action and from button-pair axes', () => {
    const m = assignAction({ ...DEFAULT_MAPPING, actions: { KeyF: 3 } }, 'KeyL', 3);
    expect(m.actions).toEqual({ KeyL: 3 });
    const g = assignAction(DEFAULT_MAPPING, 'KeyF', 5);
    expect(g.axes.gimbal).toEqual({ kind: 'none' });
    expect(g.actions.KeyF).toBe(5);
  });
});

describe('parseMapping', () => {
  it('round-trips a valid mapping', () => {
    const m = assignAction(DEFAULT_MAPPING, 'KeyF', 0);
    expect(parseMapping(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(isDefaultMapping(DEFAULT_MAPPING)).toBe(true);
    expect(isDefaultMapping(m)).toBe(false);
  });

  it('rejects junk', () => {
    expect(parseMapping(null)).toBeNull();
    expect(parseMapping({ version: 2 })).toBeNull();
    expect(parseMapping({ ...DEFAULT_MAPPING, axes: { ...DEFAULT_MAPPING.axes, up: { kind: 'axis', index: -1, invert: false } } })).toBeNull();
    expect(parseMapping({ ...DEFAULT_MAPPING, actions: { KeyF: 'a' } })).toBeNull();
    expect(parseMapping({ ...DEFAULT_MAPPING, actions: { Evil: 1 } })).toBeNull();
  });
});
