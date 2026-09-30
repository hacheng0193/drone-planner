// A per-device display setting (not project data), so it lives outside ProjectStore.
const KEY = 'dp:sceneSource';

export function readPreferredSource(storage: Pick<Storage, 'getItem'>): string | null {
  try {
    return storage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writePreferredSource(storage: Pick<Storage, 'setItem'>, id: string): void {
  try {
    storage.setItem(KEY, id);
  } catch {
    // Not remembering the choice is harmless.
  }
}

export function orderByPreference<T extends { id: string }>(items: readonly T[], preferred: string | null): T[] {
  const first = items.filter((i) => i.id === preferred);
  return [...first, ...items.filter((i) => i.id !== preferred)];
}
