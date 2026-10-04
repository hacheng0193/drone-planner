// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlightFullscreen } from '../../src/ui/fullscreen';

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'fullscreenElement');
  document.body.replaceChildren();
});

function setup() {
  const app = document.createElement('div');
  const controls = document.createElement('div');
  app.append(controls);
  document.body.append(app);
  new FlightFullscreen(app, controls, () => {});
  return { app, button: controls.querySelector<HTMLButtonElement>('button')! };
}

describe('flight fullscreen', () => {
  it('keeps an exit control when native fullscreen is unavailable and restores on Escape', async () => {
    const { app, button } = setup();
    button.click();
    await vi.waitFor(() => expect(app.classList.contains('flight-fullscreen')).toBe(true));
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toContain('退出');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(app.classList.contains('flight-fullscreen')).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('falls back to the page view when the browser rejects native fullscreen', async () => {
    const { app, button } = setup();
    app.requestFullscreen = vi.fn().mockRejectedValue(new Error('unsupported'));
    button.click();
    await vi.waitFor(() => expect(app.classList.contains('flight-fullscreen')).toBe(true));
    button.click();
    await vi.waitFor(() => expect(app.classList.contains('flight-fullscreen')).toBe(false));
  });

  it('restores the normal view after the browser exits native fullscreen', async () => {
    const { app, button } = setup();
    let fullscreenElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreenElement });
    app.requestFullscreen = async () => {
      fullscreenElement = app;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-pressed')).toBe('true'));
    fullscreenElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(app.classList.contains('flight-fullscreen')).toBe(false);
  });
});
