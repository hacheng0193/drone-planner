import { DEFAULT_MAPPING, parseMapping, type GamepadMapping } from './gamepadMapping';

// A per-device setting (not project data), keyed by controller model since axis numbering differs between pads.
const PREFIX = 'dp:gamepadMap:';

export function readMapping(storage: Pick<Storage, 'getItem'>, padId: string): GamepadMapping {
  try {
    const raw = storage.getItem(PREFIX + padId);
    return (raw && parseMapping(JSON.parse(raw))) || DEFAULT_MAPPING;
  } catch {
    return DEFAULT_MAPPING;
  }
}

export function writeMapping(storage: Pick<Storage, 'setItem'>, padId: string, mapping: GamepadMapping): void {
  try {
    storage.setItem(PREFIX + padId, JSON.stringify(mapping));
  } catch {
    // Not remembering the mapping is harmless; it still applies for this session.
  }
}

export function resetMapping(storage: Pick<Storage, 'removeItem'>, padId: string): void {
  try {
    storage.removeItem(PREFIX + padId);
  } catch {
    // Nothing stored to remove.
  }
}
