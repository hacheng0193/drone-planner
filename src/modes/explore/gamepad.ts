import { NO_INPUT, type ControlInput } from '../../engine/drone';
import { gamepadToInput } from './input';

export function pollGamepadInput(): ControlInput {
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (pad?.connected) return gamepadToInput(pad.axes, pad.buttons);
  }
  return NO_INPUT;
}
