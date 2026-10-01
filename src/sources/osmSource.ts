import { createOsmBuildingsAsync, ImageryLayer, Ion, Terrain, type Viewer } from 'cesium';
import { t } from '../i18n';
import type { SceneSource } from './SceneSource';

export class OsmSource implements SceneSource {
  readonly id = 'osm';
  get label(): string {
    return t('source.osm');
  }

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
