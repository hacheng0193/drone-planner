import type { Viewer } from 'cesium';
import { t } from '../i18n';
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
    /** The raw failures, so reasons can be re-described once the user has picked a language. */
    readonly errors: Record<string, unknown> = {},
    readonly skipped: readonly SceneSource[] = [],
  ) {
    super(message);
    this.name = 'NoSceneSourceError';
  }
}

export interface LoadResult {
  source: SceneSource;
  /** Why each earlier source failed, keyed by source id. */
  failures: Record<string, string>;
  errors: Record<string, unknown>;
  /** Sources that were tried and failed before `source` loaded. */
  skipped: readonly SceneSource[];
}

/** Builds the "X failed, switched to Y" note; call it after the UI language is final. */
export function describeFallback(skipped: readonly SceneSource[], errors: Readonly<Record<string, unknown>>, used: SceneSource): string | null {
  if (skipped.length === 0) return null;
  const notes = skipped.map((s) => t('source.loadFailed', { label: s.label, reason: describeSourceError(errors[s.id]) }));
  return notes.join(t('sep')) + t('source.fallbackTo', { label: used.label });
}

export async function loadBestSource(viewer: Viewer, sources: readonly SceneSource[]): Promise<LoadResult> {
  const failures: Record<string, string> = {};
  const errors: Record<string, unknown> = {};
  const skipped: SceneSource[] = [];
  for (const source of sources) {
    try {
      await source.load(viewer);
      return { source, failures, errors, skipped };
    } catch (e) {
      console.error(`[scene] ${source.id} failed`, e);
      errors[source.id] = e;
      failures[source.id] = describeSourceError(e);
      skipped.push(source);
    }
  }
  const notes = skipped.map((s) => t('source.loadFailed', { label: s.label, reason: failures[s.id] }));
  throw new NoSceneSourceError(notes.length > 0 ? notes.join(t('sep')) : t('source.noneConfigured'), failures, errors, skipped);
}
