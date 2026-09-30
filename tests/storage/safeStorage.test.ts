import { describe, expect, it } from 'vitest';
import { MemoryKeyValueStorage, readFlag, resolveStorage, writeFlag } from '../../src/storage/safeStorage';

describe('resolveStorage', () => {
  it('uses the browser storage when it works', () => {
    const real = new MemoryKeyValueStorage();
    expect(resolveStorage(() => real as unknown as Storage)).toEqual({ storage: real, persistent: true });
  });

  it('falls back to memory when access throws (site data blocked)', () => {
    const r = resolveStorage(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(r.persistent).toBe(false);
    r.storage.setItem('a', '1');
    expect(r.storage.getItem('a')).toBe('1');
  });

  it('falls back to memory when writes throw (e.g. Safari private mode quirks)', () => {
    const broken = {
      length: 0,
      key: () => null,
      getItem: () => null,
      setItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      removeItem: () => undefined,
    };
    expect(resolveStorage(() => broken as unknown as Storage).persistent).toBe(false);
  });
});

describe('device flags', () => {
  it('reads a default until written, then remembers', () => {
    const s = new MemoryKeyValueStorage();
    expect(readFlag(s, 'dp:shadows', true)).toBe(true);
    writeFlag(s, 'dp:shadows', false);
    expect(readFlag(s, 'dp:shadows', true)).toBe(false);
  });
});
