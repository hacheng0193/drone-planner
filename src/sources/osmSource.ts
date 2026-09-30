import { createOsmBuildingsAsync, ImageryLayer, Ion, Terrain, type Viewer } from 'cesium';
import type { SceneSource } from './SceneSource';

export class OsmSource implements SceneSource {
  readonly id = 'osm';
  readonly label = 'OSM 建物(簡易)';

  constructor(private readonly ionToken: string) {}

  async load(viewer: Viewer): Promise<void> {
    Ion.defaultAccessToken = this.ionToken;
    const buildings = await createOsmBuildingsAsync();
    viewer.imageryLayers.add(ImageryLayer.fromWorldImagery({}));
    viewer.scene.setTerrain(Terrain.fromWorldTerrain());
    viewer.scene.primitives.add(buildings);
    viewer.scene.globe.show = true;
  }
}
