import { describe, expect, it } from 'vitest';
import { orderByPreference, readPreferredSource, writePreferredSource } from '../../src/ui/sourcePreference';
import { MemoryStorage } from '../helpers/memoryStorage';

describe('source preference', () => {
  it('puts the preferred source first and keeps the rest in order', () => {
    const items = [{ id: 'google' }, { id: 'osm' }];
    expect(orderByPreference(items, 'osm').map((i) => i.id)).toEqual(['osm', 'google']);
    expect(orderByPreference(items, null).map((i) => i.id)).toEqual(['google', 'osm']);
    expect(orderByPreference(items, 'gone').map((i) => i.id)).toEqual(['google', 'osm']);
  });

  it('round-trips through storage and tolerates storage failures', () => {
    const mem = new MemoryStorage();
    writePreferredSource(mem, 'osm');
    expect(readPreferredSource(mem)).toBe('osm');
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readPreferredSource(broken)).toBeNull();
    expect(() => writePreferredSource(broken, 'osm')).not.toThrow();
  });
});
