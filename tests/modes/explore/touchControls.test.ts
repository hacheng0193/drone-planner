// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { TouchControls } from '../../../src/modes/explore/touchControls';

describe('responsive touch sticks', () => {
  it('reaches full input at the edge of a smaller pad and resets when the viewport changes', () => {
    const parent = document.createElement('div');
    const controls = new TouchControls(parent, () => {});
    const pad = parent.querySelector<HTMLElement>('.touch-stick-right')!;
    const knob = pad.firstElementChild as HTMLElement;
    // DOM test environments have no layout engine; use the measured mobile pad dimensions.
    Object.defineProperty(pad, 'clientWidth', { value: 80 });
    Object.defineProperty(knob, 'offsetWidth', { value: 30 });
    pad.getBoundingClientRect = () => new DOMRect(0, 0, 82, 82);
    pad.setPointerCapture = vi.fn();
    pad.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 41, clientY: 16 }));
    expect(controls.input.forward).toBe(1);
    expect(knob.style.transform).toBe('translate(0px, -25px)');
    window.dispatchEvent(new Event('resize'));
    expect(controls.input.forward).toBe(0);
    expect(knob.style.transform).toBe('');
  });
});

function setupYaw() {
  const parent = document.createElement('div');
  const controls = new TouchControls(parent, () => {});
  const pad = parent.querySelector<HTMLElement>('.touch-stick-left')!;
  Object.defineProperty(pad, 'clientWidth', { value: 80 });
  Object.defineProperty(pad.firstElementChild!, 'offsetWidth', { value: 30 });
  pad.getBoundingClientRect = () => new DOMRect(0, 0, 82, 82);
  for (const element of [pad, ...parent.querySelectorAll<HTMLButtonElement>('button')]) element.setPointerCapture = vi.fn();
  const lock = parent.querySelector<HTMLButtonElement>('.touch-yaw-lock')!;
  const left = parent.querySelector<HTMLButtonElement>('.touch-yaw-left')!;
  const right = parent.querySelector<HTMLButtonElement>('.touch-yaw-right')!;
  const point = (element: HTMLElement, type: string, pointerId: number, clientX = 41, clientY = 41) =>
    element.dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY }));
  return { controls, pad, lock, left, right, point };
}

describe('touch yaw lock and fine turns', () => {
  it('locks the left stick to lift and restores slower yaw after unlocking', () => {
    const { controls, pad, lock, point } = setupYaw();
    lock.click();
    expect(lock.getAttribute('aria-pressed')).toBe('true');
    point(pad, 'pointerdown', 1, 66, 16);
    expect(controls.input).toMatchObject({ yaw: 0, up: 1 });
    lock.click();
    expect(lock.getAttribute('aria-pressed')).toBe('false');
    point(pad, 'pointerdown', 2, 66, 41);
    expect(controls.input.yaw).toBe(0.35);
  });

  it('allows lift and a held fine turn together, and stops turning on release', () => {
    const { controls, pad, lock, right, point } = setupYaw();
    lock.click();
    point(pad, 'pointerdown', 1, 66, 16);
    point(right, 'pointerdown', 2);
    expect(controls.input).toMatchObject({ yaw: 0.12, up: 1 });
    point(right, 'pointerup', 2);
    expect(controls.input).toMatchObject({ yaw: 0, up: 1 });
  });

  it('cancels opposite held turns and releases them on cancellation or viewport changes', () => {
    const { controls, left, right, point } = setupYaw();
    point(left, 'pointerdown', 1);
    expect(controls.input.yaw).toBe(-0.12);
    point(right, 'pointerdown', 2);
    expect(controls.input.yaw).toBe(0);
    point(left, 'pointerup', 1);
    expect(controls.input.yaw).toBe(0.12);
    point(right, 'pointercancel', 2);
    expect(controls.input.yaw).toBe(0);
    point(left, 'pointerdown', 3);
    window.dispatchEvent(new Event('resize'));
    expect(controls.input.yaw).toBe(0);
    expect(left.classList.contains('down')).toBe(false);
  });
});
