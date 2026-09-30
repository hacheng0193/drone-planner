import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStore, describeSaveError } from '../../src/state/appStore';
import { createProject, newShot, type Project, type ViewState } from '../../src/state/project';
import { StorageFullError, type ProjectStore } from '../../src/storage/ProjectStore';

const view: ViewState = {
  lat: 25,
  lon: 121,
  height: 100,
  heading: 0,
  pitch: -10,
  time: '2026-06-21T10:00:00.000Z',
  profileId: 'mini4pro',
  lensIndex: 0,
  aspect: '16:9',
};

function fakePersist() {
  return {
    list: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    save: vi.fn<(p: Project) => Promise<void>>().mockResolvedValue(undefined),
  } satisfies ProjectStore;
}

describe('AppStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-30T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('notifies subscribers and bumps updatedAt', () => {
    const store = new AppStore(createProject(new Date('2026-01-01T00:00:00Z'), 'p1'), fakePersist(), vi.fn());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const shot = newShot(view, 10);
    store.addShot(shot);
    expect(store.get().shots).toEqual([shot]);
    expect(store.get().updatedAt).toBe('2026-09-30T00:00:00.000Z');
    expect(listener).toHaveBeenCalledExactlyOnceWith(store.get());
    unsubscribe();
    store.removeShot(shot.id);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().shots).toEqual([]);
  });

  it('keeps the shots array reference when unrelated fields change', () => {
    const store = new AppStore(createProject(new Date(), 'p1'), fakePersist(), vi.fn());
    const before = store.get().shots;
    store.setDateTime(new Date('2026-06-21T10:00:00Z'));
    store.setDroneProfile('air3');
    store.setLastView(view);
    expect(store.get().shots).toBe(before);
    expect(store.get()).toMatchObject({ dateTime: '2026-06-21T10:00:00.000Z', droneProfileId: 'air3', lastView: view });
  });

  it('debounces saves and saves the latest state', async () => {
    const persist = fakePersist();
    const store = new AppStore(createProject(new Date(), 'p1'), persist, vi.fn(), 500);
    store.setDroneProfile('air3');
    store.setDroneProfile('air3s');
    await vi.advanceTimersByTimeAsync(499);
    expect(persist.save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(persist.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ droneProfileId: 'air3s' }));
  });

  it('reports save failures and supports flush', async () => {
    const persist = fakePersist();
    persist.save.mockRejectedValueOnce(new StorageFullError());
    const onError = vi.fn();
    const store = new AppStore(createProject(new Date(), 'p1'), persist, onError);
    store.addShot(newShot(view, null));
    await store.flush();
    expect(persist.save).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.any(StorageFullError));
  });

  it('describes save errors for the user', () => {
    expect(describeSaveError(new StorageFullError())).toContain('已滿');
    expect(describeSaveError(new Error('boom'))).toBe('儲存失敗:boom');
  });
});
