import type { Viewer } from 'cesium';

/** A provider of 3D scene content; swappable so no single vendor's terms or pricing lock us in. */
export interface SceneSource {
  readonly id: string;
  readonly label: string;
  load(viewer: Viewer): Promise<void>;
}

export class NoSceneSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoSceneSourceError';
  }
}

export async function loadBestSource(
  viewer: Viewer,
  sources: readonly SceneSource[],
  onFallback: (message: string) => void,
): Promise<SceneSource> {
  const failures: string[] = [];
  for (const source of sources) {
    try {
      await source.load(viewer);
      if (failures.length > 0) onFallback(`${failures.join(';')},已改用「${source.label}」`);
      return source;
    } catch (e) {
      console.error(`[scene] ${source.id} failed`, e);
      failures.push(`「${source.label}」載入失敗`);
    }
  }
  throw new NoSceneSourceError(failures.length > 0 ? failures.join(';') : '未設定任何 3D 場景金鑰');
}
