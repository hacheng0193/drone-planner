// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { controlGroups, ControlsHelp } from '../../src/ui/controlsHelp';

function setup() {
  const parent = document.createElement('div');
  document.body.append(parent);
  new ControlsHelp(parent);
  const button = parent.querySelector<HTMLButtonElement>('.controls-toggle')!;
  const panel = parent.querySelector<HTMLElement>('.controls-panel')!;
  return { button, panel };
}

describe('ControlsHelp', () => {
  it('lists the Mode 2 flight keys and the feature keys', () => {
    const keys = controlGroups().flatMap((g) => g.rows.map((r) => r.keys));
    expect(keys).toEqual(expect.arrayContaining(['W / S', 'A / D', '↑ / ↓', '← / →', 'F', 'M']));
  });

  it('starts collapsed and expands on click', () => {
    const { button, panel } = setup();
    expect(panel.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    expect(panel.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.textContent).toContain('上升 / 下降');
    button.click();
    expect(panel.hidden).toBe(true);
  });

  it('closes with Escape', () => {
    const { button, panel } = setup();
    button.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
    expect(panel.hidden).toBe(true);
  });

  it('opens the gamepad setup and reports a custom mapping', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    const help = new ControlsHelp(parent);
    let opened = 0;
    let custom = false;
    help.addGamepadSetup(() => opened++, () => custom);
    const toggle = parent.querySelector<HTMLButtonElement>('.controls-toggle')!;
    const panel = parent.querySelector<HTMLElement>('.controls-panel')!;
    toggle.click();
    expect(panel.textContent).toContain('同 DJI 美國手');
    toggle.click();
    custom = true;
    toggle.click();
    expect(panel.textContent).toContain('已自訂');
    parent.querySelector<HTMLButtonElement>('.gamepad-setup-open')!.click();
    expect(opened).toBe(1);
    expect(panel.hidden).toBe(true);
  });
});
