import { frameGlobe, paintDots, resolveGlobe, type OrbSize, type OrbTint } from '../vendor/thinking-orbs/globe';
import { el } from '../util/dom';

export interface Orb {
  readonly canvas: HTMLCanvasElement;
  /** Stops drawing while the wait it stands for is not happening. */
  setRunning(on: boolean): void;
  destroy(): void;
}

/**
 * A small dotted globe with a scan line sweeping round it: the wait indicator for anything that
 * takes more than a moment (the 3D map arriving, detail still streaming in). Decorative; the
 * text beside it carries the meaning.
 */
export function createOrb(size: OrbSize, tint?: OrbTint): Orb {
  const canvas = el('canvas', 'orb');
  canvas.setAttribute('aria-hidden', 'true');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  const { speed, opts } = resolveGlobe(size);
  const draw = (seconds: number) => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    paintDots(ctx, frameGlobe(size, seconds * speed, opts), true, tint);
  };
  // One clock for every orb, so two on screen stay in phase.
  const now = () => performance.now() / 1000;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let wanted = true;
  let visible = true;
  let raf = 0;
  const loop = () => {
    draw(now());
    raf = requestAnimationFrame(loop);
  };
  const sync = () => {
    const run = wanted && visible && !reduced && document.visibilityState !== 'hidden';
    if (run && !raf) raf = requestAnimationFrame(loop);
    if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  // Reduced motion gets one representative frame; so does an orb that has not started yet.
  draw(reduced ? 0.6 : now());

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      })
    : null;
  observer?.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  sync();

  return {
    canvas,
    setRunning(on) {
      wanted = on;
      sync();
    },
    destroy() {
      wanted = false;
      sync();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    },
  };
}

/** The interface accent, as the ink of an orb. */
export const ORB_ACCENT: OrbTint = { r: 76, g: 194, b: 255 };
