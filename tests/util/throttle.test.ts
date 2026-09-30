import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { throttle } from '../../src/util/throttle';

describe('throttle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps firing during a continuous 60 Hz stream of calls', () => {
    const fn = vi.fn();
    const t = throttle(fn, 1000);
    for (let i = 0; i < 180; i++) {
      t(i);
      vi.advanceTimersByTime(16);
    }
    // ~2.9 s of calls → leading call plus at least two more
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(fn.mock.calls[0][0]).toBe(0);
  });

  it('delivers the latest args as a trailing call, and flush sends pending now', () => {
    const fn = vi.fn();
    const t = throttle(fn, 1000);
    t(1);
    t(2);
    t(3);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenLastCalledWith(3);
    t(4);
    t(5);
    t.flush();
    expect(fn).toHaveBeenLastCalledWith(5);
  });
});
