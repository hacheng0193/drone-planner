import { isTypingTarget, type TypingTargetLike } from './input';

const MOVEMENT_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const ACTION_CODES = new Set(['KeyF', 'KeyG', 'KeyV', 'KeyC', 'KeyL', 'KeyM', 'KeyI']);
/** Degrees of gimbal per wheel pixel (one notch ≈ 100 px ≈ 5°). */
const WHEEL_DEG_PER_PX = 1 / 20;
const LINE_HEIGHT_PX = 33;

export class KeyboardController {
  private enabled = true;
  readonly pressed = new Set<string>();
  private wheelDeg = 0;

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    // macOS never delivers keyup for keys released while Cmd is held, so drop them all now.
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') {
      this.pressed.clear();
      return;
    }
    if (e.isComposing || isTypingTarget(e.target as TypingTargetLike | null)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (MOVEMENT_CODES.has(e.code)) {
      this.pressed.add(e.code);
      e.preventDefault();
    } else if (ACTION_CODES.has(e.code) && !e.repeat) {
      this.onAction(e.code);
      e.preventDefault();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    if (!this.enabled) return;
    this.pressed.delete(e.code);
    // Keeps arrow keys from scrolling or moving focus.
    if (MOVEMENT_CODES.has(e.code) && !isTypingTarget(e.target as TypingTargetLike | null)) e.preventDefault();
  };

  private readonly releaseAll = () => this.pressed.clear();

  private readonly onVisibility = () => {
    if (document.hidden) this.pressed.clear();
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (!this.enabled) return;
    e.preventDefault();
    const px = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * LINE_HEIGHT_PX : e.deltaY;
    this.wheelDeg -= px * WHEEL_DEG_PER_PX;
  };

  constructor(
    wheelTarget: HTMLElement,
    private readonly onAction: (code: string) => void,
  ) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('visibilitychange', this.onVisibility);
    wheelTarget.addEventListener('wheel', this.onWheel, { passive: false });
  }

  consumeWheelDegrees(): number {
    const d = this.wheelDeg;
    this.wheelDeg = 0;
    return d;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.pressed.clear();
    this.wheelDeg = 0;
  }
}
