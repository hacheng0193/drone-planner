import type { Viewer } from 'cesium';
import { describe, expect, it } from 'vitest';
import { groundHeightMostDetailed } from '../../src/engine/scene';

function fakeViewer(opts: { sample: () => Promise<unknown[]>; globeShow: boolean }): Viewer {
  return {
    scene: {
      sampleHeightSupported: true,
      sampleHeightMostDetailed: opts.sample,
      globe: { show: opts.globeShow },
    },
    // Terrain not ready yet: no availability, like EllipsoidTerrainProvider.
    terrainProvider: { availability: undefined },
  } as unknown as Viewer;
}

describe('groundHeightMostDetailed', () => {
  it('resolves undefined instead of rejecting when sampling fails', async () => {
    const viewer = fakeViewer({ sample: () => Promise.reject(new Error('tileset failed')), globeShow: true });
    await expect(groundHeightMostDetailed(viewer, 121.5, 25, 1000)).resolves.toBeUndefined();
  });

  it('resolves undefined when there is no hit and terrain has no availability', async () => {
    const viewer = fakeViewer({ sample: () => Promise.resolve([undefined]), globeShow: true });
    await expect(groundHeightMostDetailed(viewer, 121.5, 25, 1000)).resolves.toBeUndefined();
  });

  it('returns the sampled height when available', async () => {
    const viewer = fakeViewer({ sample: () => Promise.resolve([{ height: 42 }]), globeShow: false });
    await expect(groundHeightMostDetailed(viewer, 121.5, 25, 1000)).resolves.toBe(42);
  });
});
