import { NO_INPUT, type ControlInput } from '../../engine/drone';
import { ACTION_CODES, mappingToInput, pressedEdges, type ActionCode, type GamepadMapping } from './gamepadMapping';
import { readMapping } from './gamepadMappingStore';

export function connectedPad(): Gamepad | null {
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (pad?.connected) return pad;
  }
  return null;
}

/** Reads the first connected gamepad through the player's mapping for that model. */
export class GamepadController {
  private cached: { padId: string; mapping: GamepadMapping } | null = null;
  private prevButtons: boolean[] = [];
  private suspended = false;

  constructor(
    private readonly storage: Pick<Storage, 'getItem'>,
    private readonly onAction: (code: ActionCode) => void,
  ) {}

  connectedPad(): Gamepad | null {
    return connectedPad();
  }

  /** The mapping in effect for the connected gamepad, or null when none is connected. */
  mapping(): GamepadMapping | null {
    const pad = connectedPad();
    return pad ? this.mappingFor(pad.id) : null;
  }

  /** Call after the stored mapping changed. */
  reload(): void {
    this.cached = null;
  }

  /** While the setup dialog listens for presses, the drone must not move or react. */
  setSuspended(suspended: boolean): void {
    this.suspended = suspended;
  }

  poll(): ControlInput {
    const pad = connectedPad();
    if (!pad) {
      this.prevButtons = [];
      return NO_INPUT;
    }
    const mapping = this.mappingFor(pad.id);
    const edges = pressedEdges(this.prevButtons, pad.buttons);
    // Track presses even while suspended so a button still held when setup closes does not fire.
    this.prevButtons = pad.buttons.map((b) => b.pressed);
    if (this.suspended) return NO_INPUT;
    for (const button of edges) {
      for (const code of ACTION_CODES) if (mapping.actions[code] === button) this.onAction(code);
    }
    return mappingToInput(mapping, pad.axes, pad.buttons);
  }

  private mappingFor(padId: string): GamepadMapping {
    if (this.cached?.padId !== padId) this.cached = { padId, mapping: readMapping(this.storage, padId) };
    return this.cached.mapping;
  }
}
