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

import { drawTile } from '../../src/ui/minimap/providerLayer';

describe('drawTile', () => {
  afterEach(() => vi.unstubAllGlobals());

  function recordingContext() {
    const calls: string[] = [];
    const ctx = {
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      translate: (x: number, y: number) => calls.push(`translate ${x} ${y}`),
      scale: (x: number, y: number) => calls.push(`scale ${x} ${y}`),
      drawImage: (_img: unknown, x: number, y: number, w: number, h: number) => calls.push(`draw ${x} ${y} ${w} ${h}`),
    };
    return { calls, ctx };
  }

  it('keeps an HTML image upright when Cesium could not flip it during decode', () => {
    const { calls, ctx } = recordingContext();
    drawTile(ctx, new Image(), 256, 256);
    expect(calls).toEqual(['draw 0 0 256 256']);
  });

  it('flips an ImageBitmap back upright after Cesium flipped it during decode', () => {
    class FakeImageBitmap {}
    vi.stubGlobal('ImageBitmap', FakeImageBitmap);
    const { calls, ctx } = recordingContext();
    drawTile(ctx, new FakeImageBitmap() as CanvasImageSource, 256, 256);
    expect(calls).toEqual(['save', 'translate 0 256', 'scale 1 -1', 'draw 0 0 256 256', 'restore']);
  });
});
