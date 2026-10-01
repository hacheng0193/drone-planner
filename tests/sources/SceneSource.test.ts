import type { Viewer } from 'cesium';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeFallback, loadBestSource, NoSceneSourceError, type SceneSource } from '../../src/sources/SceneSource';

const viewer = {} as Viewer;
const ok = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockResolvedValue(undefined) });
const failing = (id: string): SceneSource => ({ id, label: id.toUpperCase(), load: vi.fn().mockRejectedValue(new Error('403')) });

describe('loadBestSource', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('uses the first source that loads, without a fallback notice', async () => {
    const a = ok('google');
    const b = ok('osm');
    const result = await loadBestSource(viewer, [a, b]);
    expect(result).toEqual({ source: a, failures: {}, errors: {}, skipped: [] });
    expect(b.load).not.toHaveBeenCalled();
    expect(describeFallback(result.skipped, result.errors, result.source)).toBeNull();
  });

  it('falls back and tells the user which source failed', async () => {
    const g = failing('google');
    const b = ok('osm');
    const result = await loadBestSource(viewer, [g, b]);
    expect(result).toMatchObject({ source: b, failures: { google: '403' }, skipped: [g] });
    const note = describeFallback(result.skipped, result.errors, result.source)!;
    expect(note).toContain('GOOGLE');
    expect(note).toContain('OSM');
    expect(note).toContain('403');
  });

  it('throws when nothing loads or nothing is configured', async () => {
    const err = await loadBestSource(viewer, [failing('google')]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NoSceneSourceError);
    expect((err as NoSceneSourceError).failures).toEqual({ google: '403' });
    await expect(loadBestSource(viewer, [])).rejects.toThrow('未設定');
  });
});
