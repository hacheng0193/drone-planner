import { describe, expect, it } from 'vitest';
import { assignAction, DEFAULT_MAPPING } from '../../../src/modes/explore/gamepadMapping';
import { readMapping, resetMapping, writeMapping } from '../../../src/modes/explore/gamepadMappingStore';
import { MemoryStorage } from '../../helpers/memoryStorage';

describe('gamepad mapping store', () => {
  it('keeps a separate mapping per controller model', () => {
    const storage = new MemoryStorage();
    const custom = assignAction(DEFAULT_MAPPING, 'KeyF', 0);
    writeMapping(storage, 'Xbox Controller', custom);
    expect(readMapping(storage, 'Xbox Controller')).toEqual(custom);
    expect(readMapping(storage, 'DualSense')).toEqual(DEFAULT_MAPPING);
    resetMapping(storage, 'Xbox Controller');
    expect(readMapping(storage, 'Xbox Controller')).toEqual(DEFAULT_MAPPING);
  });

  it('falls back to the default for corrupt data or failing storage', () => {
    const storage = new MemoryStorage();
    storage.setItem('dp:gamepadMap:pad', '{nope');
    expect(readMapping(storage, 'pad')).toEqual(DEFAULT_MAPPING);
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(readMapping(broken, 'pad')).toEqual(DEFAULT_MAPPING);
    expect(() => writeMapping(broken, 'pad', DEFAULT_MAPPING)).not.toThrow();
    expect(() => resetMapping(broken, 'pad')).not.toThrow();
  });
});
