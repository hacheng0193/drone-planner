import { Google2DImageryProvider } from 'cesium';
import { createProviderLayer } from './providerLayer';
import type { MinimapTiles } from './tiles';

/** Google 2D roadmap in the Cesium ion Asset Depot (pairs with Google 3D tiles streamed through ion). */
export const GOOGLE_2D_ION_ASSET = 3830184;

/** Uses the ion token already set on Ion.defaultAccessToken by the scene source. */
export async function createGoogleIonTiles(): Promise<MinimapTiles> {
  const provider = await Google2DImageryProvider.fromIonAssetId({
    // Typed as string in Cesium's d.ts; it only ends up in the endpoint URL.
    assetId: String(GOOGLE_2D_ION_ASSET),
    mapType: 'roadmap',
    language: 'zh-TW',
    region: 'TW',
  });
  return {
    url: '',
    attribution: '© Google',
    maxZoom: 20,
    createLayer: () => createProviderLayer(provider, '© Google', 20),
  };
}
