import { t } from '../i18n';
import type { Project } from '../state/project';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  shotCount: number;
}

/** Persistence boundary; a CloudProjectStore can implement this later without touching UI or engine. */
export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<Project | null>;
  save(project: Project): Promise<void>;
  delete(id: string): Promise<void>;
}

export class StorageFullError extends Error {
  constructor() {
    super(t('storage.full'));
    this.name = 'StorageFullError';
  }
}
