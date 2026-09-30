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
    expect(await loadBestSource(viewer, [a, b], onFallback)).toEqual({ source: a, failures: {} });
    expect(b.load).not.toHaveBeenCalled();
    expect(onFallback).not.toHaveBeenCalled();
  });

  it('falls back and tells the user which source failed', async () => {
    const onFallback = vi.fn();
    const b = ok('osm');
    expect(await loadBestSource(viewer, [failing('google'), b], onFallback)).toEqual({ source: b, failures: { google: '403' } });
    expect(onFallback).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('GOOGLE'));
    expect(onFallback.mock.calls[0][0]).toContain('OSM');
    expect(onFallback.mock.calls[0][0]).toContain('403');
  });

  it('throws when nothing loads or nothing is configured', async () => {
    const err = await loadBestSource(viewer, [failing('google')], vi.fn()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NoSceneSourceError);
    expect((err as NoSceneSourceError).failures).toEqual({ google: '403' });
    await expect(loadBestSource(viewer, [], vi.fn())).rejects.toThrow('未設定');
  });
});
