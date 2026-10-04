import { describe, expect, it } from 'vitest';
import { stickVector, touchToInput } from '../../../src/modes/explore/touchMath';

describe('stickVector', () => {
  it('is centred inside the deadzone', () => {
    expect(stickVector(3, -4, 50)).toEqual({ x: 0, y: 0 });
  });

  it('treats up on screen as positive y and clamps to the unit square', () => {
    expect(stickVector(0, -500, 50)).toEqual({ x: 0, y: 1 });
    expect(stickVector(500, 0, 50)).toEqual({ x: 1, y: 0 });
    expect(stickVector(-500, 500, 50)).toEqual({ x: -1, y: -1 });
  });

  it('rescales past the deadzone so small pushes start from zero', () => {
    const v = stickVector(25, 0, 50, 0.2);
    expect(v.x).toBeCloseTo((0.5 - 0.2) / 0.8);
    expect(v.y).toBe(0);
  });

  it('never produces -0', () => {
    expect(Object.is(stickVector(0, 0, 50).y, 0)).toBe(true);
  });
});

describe('touchToInput', () => {
  it('maps the left stick to yaw/throttle and the right stick to roll/pitch (Mode 2)', () => {
    expect(touchToInput({ x: 0.5, y: -1 }, { x: -1, y: 0.25 }, 1)).toEqual({ yaw: 0.0875, up: -1, right: -1, forward: 0.25, gimbal: 1 });
  });

  it('limits stick yaw and makes small pushes gentler without reducing lift', () => {
    expect(touchToInput({ x: 1, y: 1 }, { x: 0, y: 0 }, 0)).toMatchObject({ yaw: 0.35, up: 1 });
    expect(touchToInput({ x: -1, y: -1 }, { x: 0, y: 0 }, 0)).toMatchObject({ yaw: -0.35, up: -1 });
  });

  it('locks only stick yaw while allowing separate fine-turn buttons', () => {
    expect(touchToInput({ x: 1, y: 1 }, { x: -1, y: 0.5 }, 1, { yawLocked: true })).toEqual({ yaw: 0, up: 1, right: -1, forward: 0.5, gimbal: 1 });
    expect(touchToInput({ x: 1, y: 1 }, { x: 0, y: 0 }, 0, { yawLocked: true, yawButtons: -1 }).yaw).toBe(-0.12);
    expect(touchToInput({ x: -1, y: 0 }, { x: 0, y: 0 }, 0, { yawButtons: 1 }).yaw).toBe(0.12);
    expect(touchToInput({ x: 1, y: 0 }, { x: 0, y: 0 }, 0, { yawButtons: 0 }).yaw).toBe(0);
  });
});
