import L from 'leaflet';
import { t } from '../../i18n';

type RequestImage = (x: number, y: number, level: number) => Promise<CanvasImageSource> | undefined;

/** Cesium returns undefined when it cannot schedule a request this frame; keep asking for a while. */
export async function loadTileImage(request: RequestImage, x: number, y: number, z: number, retries = 40, delayMs = 100): Promise<CanvasImageSource> {
  for (let attempt = 0; attempt < retries; attempt++) {
    const pending = request(x, y, z);
    if (pending) return pending;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(t('err.tileSchedule'));
}

type TileContext = Pick<CanvasRenderingContext2D, 'save' | 'restore' | 'translate' | 'scale'> & {
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
};

/** Cesium flips ImageBitmap during decode, but its HTMLImageElement fallback stays upright. */
export function drawTile(ctx: TileContext, img: CanvasImageSource, width: number, height: number): void {
  if (typeof ImageBitmap === 'undefined' || !(img instanceof ImageBitmap)) {
    ctx.drawImage(img, 0, 0, width, height);
    return;
  }
  ctx.save();
  ctx.translate(0, height);
  ctx.scale(1, -1);
  ctx.drawImage(img, 0, 0, width, height);
  ctx.restore();
}

/** Leaflet layer that draws tiles from a Cesium imagery provider (Web Mercator, same XYZ scheme). */
export function createProviderLayer(provider: { requestImage: RequestImage }, attribution: string, maxZoom: number): L.GridLayer {
  const Layer = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const tile = document.createElement('canvas');
      const size = (this as L.GridLayer).getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      loadTileImage((x, y, level) => provider.requestImage(x, y, level), coords.x, coords.y, coords.z).then(
        (img) => {
          const ctx = tile.getContext('2d');
          if (ctx) drawTile(ctx, img, size.x, size.y);
          done(undefined, tile);
        },
        (e: Error) => done(e, tile),
      );
      return tile;
    },
  });
  // L.Class.extend's typings drop the constructor signature.
  const LayerCtor = Layer as unknown as new (options: L.GridLayerOptions) => L.GridLayer;
  return new LayerCtor({ attribution, maxZoom });
}
