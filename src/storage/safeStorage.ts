import type { KeyValueStorage } from './LocalProjectStore';

/** Session-only stand-in used when the browser refuses site storage. */
export class MemoryKeyValueStorage implements KeyValueStorage {
  private readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const PROBE_KEY = 'dp:probe';

/**
 * Returns the browser storage if it can actually be read and written; otherwise an in-memory
 * store, so the app still runs (changes just are not kept after the tab closes).
 */
export function resolveStorage(get: () => Storage): { storage: KeyValueStorage; persistent: boolean } {
  try {
    const storage = get();
    storage.setItem(PROBE_KEY, '1');
    storage.removeItem(PROBE_KEY);
    return { storage, persistent: true };
  } catch {
    return { storage: new MemoryKeyValueStorage(), persistent: false };
  }
}

/** Per-device on/off preference (display settings, not project data). */
export function readFlag(storage: Pick<KeyValueStorage, 'getItem'>, key: string, fallback: boolean): boolean {
  try {
    const v = storage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export function writeFlag(storage: Pick<KeyValueStorage, 'setItem'>, key: string, value: boolean): void {
  try {
    storage.setItem(key, value ? '1' : '0');
  } catch {
    // Not remembering a display preference is harmless.
  }
}
