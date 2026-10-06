import { t } from '../i18n';
import { StorageFullError, type ProjectStore } from '../storage/ProjectStore';
import { debounce, type Debounced } from '../util/debounce';
import { isFlightSpeed, parseGeoPosition, parseViewState, type GeoPosition, type Project, type Shot, type ViewState } from './project';
import { editShot, type ShotEdit } from '../engine/shot';

type Listener = (project: Project) => void;

/** Single source of truth for the open project; every change is auto-saved after a short delay. */
export class AppStore {
  private project: Project;
  private readonly listeners = new Set<Listener>();
  private readonly scheduleSave: Debounced<[]>;
  private pendingSave: Promise<boolean> = Promise.resolve(true);
  private transitioning = false;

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

  /** Appends, or inserts right after `afterId` when that shot exists. */
  addShot(shot: Shot, afterId?: string): void {
    this.update((p) => {
      const i = afterId === undefined ? -1 : p.shots.findIndex(s => s.id === afterId);
      return { ...p, shots: i < 0 ? [...p.shots, shot] : [...p.shots.slice(0, i + 1), shot, ...p.shots.slice(i + 1)] };
    });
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

  setTakeoff(position: GeoPosition | null): void {
    if (position !== null && !parseGeoPosition(position)) throw new Error('Invalid takeoff position');
    this.update(p => ({ ...p, takeoff: position }));
  }

  /** Async map results only apply while the exact shot is still current. */
  applyPlannedShot(expected: Shot, next: Shot): boolean {
    if (!this.project.shots.includes(expected) || next.id !== expected.id) return false;
    const validated = editShot(next, {});
    this.update(p => ({ ...p, shots: p.shots.map(s => s === expected ? validated : s) }));
    return true;
  }

  async openProject(next: Project): Promise<void> {
    if (this.transitioning) throw new Error('Project transition already in progress');
    this.transitioning = true;
    try {
      const current = this.project;
      if (!await this.flush()) throw new Error(t('save.failed', { message: t('projects.saveBeforeSwitch') }));
      if (this.project !== current) throw new Error(t('projects.editedWhileSwitching'));
      await this.persist.save(next);
      if (this.project !== current) throw new Error(t('projects.editedWhileSwitching'));
      this.scheduleSave.cancel();
      this.project = next;
      for (const listener of this.listeners) listener(next);
    } finally { this.transitioning = false; }
  }

  /** Google Maps content must not be stored, so thumbnails are dropped while a Google source is active. */
  stripThumbnails(): void {
    if (!this.project.shots.some((s) => s.thumbnail !== undefined)) return;
    this.update((p) => ({
      ...p,
      shots: p.shots.map(({ thumbnail: _dropped, ...rest }) => rest),
    }));
  }

  setFlightSpeed(speed: number): void {
    if (!isFlightSpeed(speed)) throw new Error('Invalid flight speed');
    this.update((p) => ({ ...p, flightSpeed: speed }));
  }

  setDateTime(instant: Date): void {
    this.update((p) => ({ ...p, dateTime: instant.toISOString() }));
  }

  setDroneProfile(id: string): void {
    this.update((p) => ({ ...p, droneProfileId: id }));
  }

  setLastView(view: ViewState): void {
    const lastView = parseViewState(view);
    if (!lastView) throw new Error('Invalid view');
    this.update((p) => ({ ...p, lastView }));
  }

  async flush(): Promise<boolean> {
    this.scheduleSave.cancel();
    return this.saveNow();
  }

  private update(change: (p: Project) => Project): void {
    this.project = { ...change(this.project), updatedAt: new Date().toISOString() };
    for (const listener of this.listeners) listener(this.project);
    this.scheduleSave();
  }

  private saveNow(): Promise<boolean> {
    const snapshot = this.project;
    this.pendingSave = this.pendingSave.then(async () => {
      try { await this.persist.save(snapshot); return true; }
      catch (e) { this.onSaveError(e); return false; }
    });
    return this.pendingSave;
  }
}

export function describeSaveError(e: unknown): string {
  if (e instanceof StorageFullError) return t('save.full');
  return t('save.failed', { message: e instanceof Error ? e.message : String(e) });
}
