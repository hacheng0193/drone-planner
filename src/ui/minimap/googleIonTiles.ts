import { Google2DImageryProvider } from 'cesium';
import { GOOGLE_LOGO_HTML, googleAttributionHtml, lonLatToTile } from './attribution';
import { createProviderLayer } from './providerLayer';
import { googleLanguage, type MinimapTiles } from './tiles';

/** Google 2D roadmap in the Cesium ion Asset Depot (pairs with Google 3D tiles streamed through ion). */
export const GOOGLE_2D_ION_ASSET = 3830184;

/** Uses the ion token already set on Ion.defaultAccessToken by the scene source. */
export async function createGoogleIonTiles(): Promise<MinimapTiles> {
  const provider = await Google2DImageryProvider.fromIonAssetId({
    // Typed as string in Cesium's d.ts; it only ends up in the endpoint URL.
    assetId: String(GOOGLE_2D_ION_ASSET),
    mapType: 'roadmap',
    ...googleLanguage(),
  });
  return {
    url: '',
    attribution: GOOGLE_LOGO_HTML,
    maxZoom: 20,
    createLayer: () => createProviderLayer(provider, GOOGLE_LOGO_HTML, 20),
    // Viewport-dependent "Map data ©…" comes from the tile credits Cesium fetched for this level.
    attributionFor: async (b, zoom) => {
      const { x, y } = lonLatToTile((b.east + b.west) / 2, (b.north + b.south) / 2, zoom);
      const credits = provider.getTileCredits(x, y, zoom) ?? [];
      return googleAttributionHtml(credits.map((c) => c.html));
    },
  };
}
