import { parseProject, type Project } from '../state/project';
import { StorageFullError, type ProjectStore, type ProjectSummary } from './ProjectStore';

export type KeyValueStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'dp:project:';

function isQuotaError(e: unknown): boolean {
  return e instanceof Error && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');
}

export class LocalProjectStore implements ProjectStore {
  constructor(private readonly storage: KeyValueStorage) {}

  async list(): Promise<ProjectSummary[]> {
    const out: ProjectSummary[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      const p = this.read(key);
      if (p) out.push({ id: p.id, name: p.name, updatedAt: p.updatedAt, shotCount: p.shots.length });
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string): Promise<Project | null> {
    return this.read(PREFIX + id);
  }

  async save(project: Project): Promise<void> {
    try {
      this.storage.setItem(PREFIX + project.id, JSON.stringify(project));
    } catch (e) {
      if (isQuotaError(e)) throw new StorageFullError();
      throw e;
    }
  }

  async delete(id: string): Promise<void> {
    this.storage.removeItem(PREFIX + id);
  }

  private read(key: string): Project | null {
    const raw = this.storage.getItem(key);
    if (raw === null) return null;
    try {
      return parseProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }
}
