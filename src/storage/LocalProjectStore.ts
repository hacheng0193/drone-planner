import { parseProject, type Project, type Shot } from '../state/project';
import { StorageFullError, type ProjectStore, type ProjectSummary } from './ProjectStore';

export type KeyValueStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

const PREFIX = 'dp:project:';
/** Thumbnails live under their own keys so routine saves only rewrite the small project JSON. */
const THUMB_PREFIX = 'dp:thumb:';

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
    const p = this.read(PREFIX + id);
    if (!p) return null;
    return { ...p, shots: p.shots.map((s) => this.withThumbnail(s)) };
  }

  async save(project: Project): Promise<void> {
    try {
      const previous = this.read(PREFIX + project.id);
      for (const shot of project.shots) {
        if (shot.thumbnail !== undefined && this.storage.getItem(THUMB_PREFIX + shot.id) === null) {
          this.storage.setItem(THUMB_PREFIX + shot.id, shot.thumbnail);
        }
      }
      const stripped = { ...project, shots: project.shots.map(({ thumbnail: _t, ...rest }) => rest) };
      this.storage.setItem(PREFIX + project.id, JSON.stringify(stripped));
      // Thumbnails of shots that were removed, or whose picture was dropped.
      const kept = new Set(project.shots.filter((s) => s.thumbnail !== undefined).map((s) => s.id));
      for (const shot of previous?.shots ?? []) if (!kept.has(shot.id)) this.storage.removeItem(THUMB_PREFIX + shot.id);
    } catch (e) {
      if (isQuotaError(e)) throw new StorageFullError();
      throw e;
    }
  }

  async delete(id: string): Promise<void> {
    for (const shot of this.read(PREFIX + id)?.shots ?? []) this.storage.removeItem(THUMB_PREFIX + shot.id);
    this.storage.removeItem(PREFIX + id);
  }

  private withThumbnail(shot: Shot): Shot {
    // Older saves embedded thumbnails in the project JSON; keep reading those too.
    if (shot.thumbnail !== undefined) return shot;
    const thumbnail = this.storage.getItem(THUMB_PREFIX + shot.id);
    return thumbnail === null ? shot : { ...shot, thumbnail };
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
