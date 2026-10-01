import type { Viewer } from 'cesium';
import { t } from '../i18n';

/** Grabs the next rendered frame as a small JPEG (read inside postRender, while the WebGL buffer is valid). */
export function captureFrame(viewer: Viewer, maxWidth = 320, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const scene = viewer.scene;
    const remove = scene.postRender.addEventListener(() => {
      remove();
      try {
        const src = scene.canvas;
        const scale = Math.min(1, maxWidth / src.width);
        const out = document.createElement('canvas');
        out.width = Math.round(src.width * scale);
        out.height = Math.round(src.height * scale);
        const ctx = out.getContext('2d');
        if (!ctx) throw new Error(t('capture.noCanvas'));
        ctx.drawImage(src, 0, 0, out.width, out.height);
        resolve(out.toDataURL('image/jpeg', quality));
      } catch (e) {
        reject(e);
      }
    });
    scene.requestRender();
  });
}
