import type { Viewer } from 'cesium';
import { describeSourceError } from './sourceStatus';

/** A provider of 3D scene content; swappable so no single vendor's terms or pricing lock us in. */
export interface SceneSource {
  readonly id: string;
  readonly label: string;
  load(viewer: Viewer): Promise<void>;
}

export class NoSceneSourceError extends Error {
  constructor(
    message: string,
    readonly failures: Record<string, string>,
  ) {
    super(message);
    this.name = 'NoSceneSourceError';
  }
}

export interface LoadResult {
  source: SceneSource;
  /** Why each earlier source failed, keyed by source id. */
  failures: Record<string, string>;
}

export async function loadBestSource(
  viewer: Viewer,
  sources: readonly SceneSource[],
  onFallback: (message: string) => void,
): Promise<LoadResult> {
  const failures: Record<string, string> = {};
  const notes: string[] = [];
  for (const source of sources) {
    try {
      await source.load(viewer);
      if (notes.length > 0) onFallback(`${notes.join(';')},已改用「${source.label}」`);
      return { source, failures };
    } catch (e) {
      console.error(`[scene] ${source.id} failed`, e);
      failures[source.id] = describeSourceError(e);
      notes.push(`「${source.label}」載入失敗(${failures[source.id]})`);
    }
  }
  throw new NoSceneSourceError(notes.length > 0 ? notes.join(';') : '未設定任何 3D 場景金鑰', failures);
}
