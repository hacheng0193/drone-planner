import { describe, expect, it } from 'vitest';
import { createProject } from '../../src/state/project';
import { LocalProjectStore } from '../../src/storage/LocalProjectStore';
import { StorageFullError } from '../../src/storage/ProjectStore';
import { MemoryStorage } from '../helpers/memoryStorage';

describe('LocalProjectStore', () => {
  it('saves, gets and deletes projects', async () => {
    const store = new LocalProjectStore(new MemoryStorage());
    const p = createProject(new Date('2026-09-30T00:00:00Z'), 'p1');
    await store.save(p);
    expect(await store.get('p1')).toEqual(p);
    await store.delete('p1');
    expect(await store.get('p1')).toBeNull();
  });

  it('lists summaries newest first and skips foreign or corrupt entries', async () => {
    const mem = new MemoryStorage();
    const store = new LocalProjectStore(mem);
    await store.save({ ...createProject(new Date(), 'old'), updatedAt: '2026-01-01T00:00:00.000Z' });
    await store.save({ ...createProject(new Date(), 'new'), updatedAt: '2026-06-01T00:00:00.000Z' });
    mem.setItem('dp:project:broken', '{not json');
    mem.setItem('someone-else', 'x');
    const list = await store.list();
    expect(list.map((s) => s.id)).toEqual(['new', 'old']);
    expect(list[0]).toEqual({ id: 'new', name: '未命名專案', updatedAt: '2026-06-01T00:00:00.000Z', shotCount: 0 });
    expect(await store.get('broken')).toBeNull();
  });

  it('returns null for unsupported schema versions instead of crashing', async () => {
    const mem = new MemoryStorage();
    mem.setItem('dp:project:future', JSON.stringify({ ...createProject(new Date(), 'future'), schemaVersion: 99 }));
    expect(await new LocalProjectStore(mem).get('future')).toBeNull();
  });

  it('throws StorageFullError when the quota is exceeded', async () => {
    const store = new LocalProjectStore(new MemoryStorage(50));
    await expect(store.save(createProject(new Date(), 'p1'))).rejects.toBeInstanceOf(StorageFullError);
  });
});

import { newShot, type ViewState } from '../../src/state/project';

describe('LocalProjectStore thumbnails', () => {
  const view: ViewState = { lat: 25, lon: 121, height: 100, heading: 0, pitch: -10, time: '2026-06-21T10:00:00.000Z', profileId: 'mini4pro', lensIndex: 0, aspect: '16:9' };
  const THUMB = `data:image/jpeg;base64,${'x'.repeat(5000)}`;

  it('keeps thumbnails out of the project JSON but restores them on read', async () => {
    const mem = new MemoryStorage();
    const store = new LocalProjectStore(mem);
    const shot = newShot(view, 10, THUMB);
    const p = { ...createProject(new Date(), 'p1'), shots: [shot] };
    await store.save(p);
    expect(mem.getItem('dp:project:p1')!.length).toBeLessThan(2000);
    expect(await store.get('p1')).toEqual(p);
  });

  it('does not rewrite unchanged thumbnails on every save', async () => {
    const mem = new MemoryStorage();
    const writes: string[] = [];
    const orig = mem.setItem.bind(mem);
    mem.setItem = (k: string, v: string) => {
      writes.push(k);
      orig(k, v);
    };
    const store = new LocalProjectStore(mem);
    const p = { ...createProject(new Date(), 'p1'), shots: [newShot(view, 10, THUMB)] };
    await store.save(p);
    writes.length = 0;
    await store.save({ ...p, name: 'renamed' });
    expect(writes).toEqual(['dp:project:p1']);
  });

  it('removes thumbnails of deleted shots and of deleted projects', async () => {
    const mem = new MemoryStorage();
    const store = new LocalProjectStore(mem);
    const a = newShot(view, 1, THUMB);
    const b = newShot(view, 2, THUMB);
    const p = { ...createProject(new Date(), 'p1'), shots: [a, b] };
    await store.save(p);
    await store.save({ ...p, shots: [a] });
    expect(mem.getItem(`dp:thumb:${b.id}`)).toBeNull();
    expect(mem.getItem(`dp:thumb:${a.id}`)).toBe(THUMB);
    await store.delete('p1');
    expect(mem.getItem(`dp:thumb:${a.id}`)).toBeNull();
  });
});
