import { describe, expect, it } from 'vitest';
import { isRenderMode, settle } from '../../src/render/settle';

describe('isRenderMode', () => {
  it('is on only for ?render=1', () => {
    expect(isRenderMode('?render=1')).toBe(true);
    expect(isRenderMode('?x=2&render=1')).toBe(true);
    expect(isRenderMode('')).toBe(false);
    expect(isRenderMode('?render=0')).toBe(false);
    expect(isRenderMode('?rendering=1')).toBe(false);
  });
});

describe('settle', () => {
  const clock = () => {
    let t = 0;
    return { now: () => t, step: async () => { t += 16; } };
  };

  it('resolves once the scene stays settled for the required frames', async () => {
    const c = clock();
    const states = [false, false, true, true, true, true];
    let i = 0;
    const r = await settle(() => states[Math.min(i++, states.length - 1)], c.step, { minStableFrames: 3, timeoutMs: 10000, now: c.now });
    expect(r.settled).toBe(true);
    expect(r.frames).toBe(5);
  });

  it('restarts the stable count when loading resumes', async () => {
    const c = clock();
    const states = [true, true, false, true, true, true];
    let i = 0;
    const r = await settle(() => states[Math.min(i++, states.length - 1)], c.step, { minStableFrames: 3, timeoutMs: 10000, now: c.now });
    expect(r.frames).toBe(6);
  });

  it('gives up after the timeout instead of hanging', async () => {
    const c = clock();
    const r = await settle(() => false, c.step, { minStableFrames: 3, timeoutMs: 160, now: c.now });
    expect(r.settled).toBe(false);
    expect(r.frames).toBeLessThanOrEqual(11);
  });
});
