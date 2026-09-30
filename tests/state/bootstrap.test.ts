import { describe, expect, it } from 'vitest';
import { loadOrCreateProject } from '../../src/state/bootstrap';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';

describe('loadOrCreateProject', () => {
  it('creates and saves a project when none exist', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    const p = await loadOrCreateProject(store);
    expect((await store.list()).map((s) => s.id)).toEqual([p.id]);
  });

  it('opens the most recently updated project', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    await store.save({ ...createProject(new Date(), 'old'), updatedAt: '2026-01-01T00:00:00.000Z' });
    await store.save({ ...createProject(new Date(), 'new'), updatedAt: '2026-06-01T00:00:00.000Z' });
    expect((await loadOrCreateProject(store)).id).toBe('new');
  });

  it('still returns a project when saving fails', async () => {
    const store = new LocalProjectStore(new MemoryStorage(10));
    expect((await loadOrCreateProject(store)).schemaVersion).toBe(1);
  });
});
