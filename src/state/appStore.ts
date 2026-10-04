import { t } from '../i18n';
import { StorageFullError, type ProjectStore } from '../storage/ProjectStore';
import { debounce, type Debounced } from '../util/debounce';
import type { Project, Shot, ViewState } from './project';
import { editShot, type ShotEdit } from '../engine/shot';

type Listener = (project: Project) => void;

/** Single source of truth for the open project; every change is auto-saved after a short delay. */
export class AppStore {
  private project: Project;
  private readonly listeners = new Set<Listener>();
  private readonly scheduleSave: Debounced<[]>;

  constructor(
    initial: Project,
    private readonly persist: ProjectStore,
    private readonly onSaveError: (e: unknown) => void,
    saveDelayMs = 500,
  ) {
    this.project = initial;
    this.scheduleSave = debounce(() => void this.saveNow(), saveDelayMs);
  }

  get(): Project {
    return this.project;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  addShot(shot: Shot): void {
    this.update((p) => ({ ...p, shots: [...p.shots, shot] }));
  }

  removeShot(id: string): void {
    this.update((p) => ({ ...p, shots: p.shots.filter((s) => s.id !== id) }));
  }

  updateShot(id: string, patch: ShotEdit): void {
    this.update((p) => ({ ...p, shots: p.shots.map((s) => s.id === id ? editShot(s, patch) : s) }));
  }

  reorderShots(ids: readonly string[]): void {
    const shots = this.project.shots;
    if (ids.length !== shots.length || new Set(ids).size !== ids.length || ids.some(id => !shots.some(s => s.id === id))) {
      throw new Error('Invalid shot order');
    }
    this.update((p) => ({ ...p, shots: ids.map(id => shots.find(s => s.id === id)!) }));
  }

  rename(name: string): void {
    if (!name.trim()) throw new Error('Project name is required');
    this.update((p) => ({ ...p, name: name.trim() }));
  }

  /** Google Maps content must not be stored, so thumbnails are dropped while a Google source is active. */
  stripThumbnails(): void {
    if (!this.project.shots.some((s) => s.thumbnail !== undefined)) return;
    this.update((p) => ({
      ...p,
      shots: p.shots.map(({ thumbnail: _dropped, ...rest }) => rest),
    }));
  }

  setDateTime(instant: Date): void {
    this.update((p) => ({ ...p, dateTime: instant.toISOString() }));
  }

  setDroneProfile(id: string): void {
    this.update((p) => ({ ...p, droneProfileId: id }));
  }

  setLastView(view: ViewState): void {
    this.update((p) => ({ ...p, lastView: view }));
  }

  async flush(): Promise<void> {
    this.scheduleSave.cancel();
    await this.saveNow();
  }

  private update(change: (p: Project) => Project): void {
    this.project = { ...change(this.project), updatedAt: new Date().toISOString() };
    for (const listener of this.listeners) listener(this.project);
    this.scheduleSave();
  }

  private async saveNow(): Promise<void> {
    try {
      await this.persist.save(this.project);
    } catch (e) {
      this.onSaveError(e);
    }
  }
}

export function describeSaveError(e: unknown): string {
  if (e instanceof StorageFullError) return t('save.full');
  return t('save.failed', { message: e instanceof Error ? e.message : String(e) });
}
