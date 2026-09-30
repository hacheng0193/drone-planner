// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadTileImage } from '../../src/ui/minimap/providerLayer';

describe('loadTileImage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('retries while Cesium cannot schedule the request yet', async () => {
    const img = { width: 256 };
    const request = vi.fn().mockReturnValueOnce(undefined).mockReturnValueOnce(undefined).mockReturnValue(Promise.resolve(img));
    const p = loadTileImage(request, 3, 4, 5, 10, 50);
    await vi.advanceTimersByTimeAsync(100);
    await expect(p).resolves.toBe(img);
    expect(request).toHaveBeenCalledTimes(3);
    expect(request).toHaveBeenLastCalledWith(3, 4, 5);
  });

  it('gives up after the retry budget', async () => {
    const request = vi.fn().mockReturnValue(undefined);
    const p = loadTileImage(request, 0, 0, 0, 3, 50);
    const assertion = expect(p).rejects.toThrow('無法排程');
    await vi.advanceTimersByTimeAsync(200);
    await assertion;
  });
});
