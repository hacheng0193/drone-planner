import { Cesium3DTileset, Ion, type Viewer } from 'cesium';
import type { SceneSource } from './SceneSource';

/** Google Photorealistic 3D Tiles in the Cesium ion Asset Depot. */
export const GOOGLE_PHOTOREALISTIC_ION_ASSET = 2275207;

/**
 * The same Google photorealistic mesh, streamed through Cesium ion with the ion token.
 * ion's free Community plan is for non-commercial use only; commercial use needs a paid ion
 * plan or the direct Google source.
 */
export class GoogleIonSource implements SceneSource {
  readonly id = 'google-ion';
  readonly label: string;

  constructor(
    private readonly ionToken: string,
    private readonly onTileError: () => void,
    /** Distinguishes tokens in messages, e.g. " #2". */
    labelSuffix = '',
  ) {
    this.label = `Google 寫實(ion)${labelSuffix}`;
  }

  async load(viewer: Viewer): Promise<void> {
    Ion.defaultAccessToken = this.ionToken;
    const tileset = await Cesium3DTileset.fromIonAssetId(GOOGLE_PHOTOREALISTIC_ION_ASSET);
    tileset.tileFailed.addEventListener(() => this.onTileError());
    viewer.scene.primitives.add(tileset);
    viewer.scene.globe.show = false;
  }
}
