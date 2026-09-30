import { createGooglePhotorealistic3DTileset, type Viewer } from 'cesium';
import type { SceneSource } from './SceneSource';

export class GoogleSource implements SceneSource {
  readonly id = 'google';
  readonly label = 'Google 寫實 3D';

  constructor(
    private readonly apiKey: string,
    private readonly onTileError: () => void,
  ) {}

  async load(viewer: Viewer): Promise<void> {
    // Throws on an invalid key before anything is added to the scene.
    const tileset = await createGooglePhotorealistic3DTileset({ key: this.apiKey, onlyUsingWithGoogleGeocoder: true });
    tileset.tileFailed.addEventListener(() => this.onTileError());
    viewer.scene.primitives.add(tileset);
    // Google tiles already contain terrain; the bare globe would z-fight with them.
    viewer.scene.globe.show = false;
  }
}
