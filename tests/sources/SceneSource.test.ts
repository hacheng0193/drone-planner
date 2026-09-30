import type { Viewer } from 'cesium';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBestSource, NoSceneSourceError, type SceneSource } from '../../src/sources/SceneSource';

const viewer = {} as Viewer;
const ok = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockResolvedValue(undefined) });
const failing = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockRejectedValue(new Error('403')) });

describe('loadBestSource', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('uses the first source that loads, without a fallback notice', async () => {
    const onFallback = vi.fn();
    const a = ok('google');
    const b = ok('osm');
    expect(await loadBestSource(viewer, [a, b], onFallback)).toBe(a);
    expect(b.load).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('falls back and tells the user which source failed', async () => {
    const onFallback = vi.fn();
    const b = ok('osm');
    expect(await loadBestSource(viewer, [failing('google'), b], onFallback)).toBe(b);
    expect(onFallback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('GOOGLE'));
    expect(onFallback.mock.calls[0][0]).toContain('OSM');
  });

  it('throws when nothing loads or nothing is configured', async () => {
    await expect(loadBestSource(viewer, [failing('google')], vi.fn())).rejects.toBeInstanceOf(NoSceneSourceError);
    await expect(loadBestSource(viewer, [], vi.fn())).rejects.toThrow('未設定');
  });
});
