// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { MemoryKeyValueStorage } from '../../src/storage/safeStorage';
import { PLACES } from '../../src/ui/places';
import { markWelcomeSeen, shouldShowWelcome, Welcome } from '../../src/ui/welcome';

describe('shouldShowWelcome', () => {
  it('shows for a first visit with no shared view', () => {
    expect(shouldShowWelcome(new MemoryKeyValueStorage(), '')).toBe(true);
  });

  it('stays hidden once seen', () => {
    const storage = new MemoryKeyValueStorage();
    markWelcomeSeen(storage);
    expect(shouldShowWelcome(storage, '')).toBe(false);
  });

  it('stays hidden for a shared view link, without marking it seen', () => {
    const storage = new MemoryKeyValueStorage();
    expect(shouldShowWelcome(storage, '#v=abc')).toBe(false);
    expect(shouldShowWelcome(storage, '')).toBe(true);
  });

  it('shows again when storage throws', () => {
    const broken = { getItem: () => { throw new Error('blocked'); } };
    expect(shouldShowWelcome(broken, '')).toBe(true);
  });
});

describe('PLACES', () => {
  it('has valid, distinct coordinates', () => {
    expect(PLACES.map((p) => p.id)).toEqual(['taipei101', 'tokyoTower', 'newYork', 'london', 'pragueCastle']);
    for (const p of PLACES) {
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
    }
    expect(new Set(PLACES.map((p) => `${p.lat},${p.lon}`)).size).toBe(PLACES.length);
  });
});

describe('Welcome', () => {
  function setup() {
    const parent = document.createElement('div');
    document.body.append(parent);
    const onPickPlace = vi.fn();
    const onOpenControls = vi.fn();
    const onClose = vi.fn();
    const welcome = new Welcome(parent, { onPickPlace, onOpenControls, onClose });
    return { parent, welcome, onPickPlace, onOpenControls, onClose };
  }

  it('is hidden until shown and closes with Escape', () => {
    const { parent, welcome, onClose } = setup();
    const root = parent.querySelector<HTMLElement>('.welcome')!;
    expect(root.hidden).toBe(true);
    welcome.show();
    expect(root.hidden).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(root.hidden).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('picking a place closes the card and reports the place', () => {
    const { parent, welcome, onPickPlace } = setup();
    welcome.show();
    const buttons = parent.querySelectorAll<HTMLButtonElement>('.welcome-places button');
    expect(buttons).toHaveLength(PLACES.length);
    buttons[1].click();
    expect(onPickPlace).toHaveBeenCalledWith(PLACES[1]);
    expect(parent.querySelector<HTMLElement>('.welcome')!.hidden).toBe(true);
  });

  it('the controls link closes the card and opens the controls panel', () => {
    const { parent, welcome, onOpenControls } = setup();
    welcome.show();
    parent.querySelector<HTMLButtonElement>('.welcome-controls')!.click();
    expect(onOpenControls).toHaveBeenCalled();
    expect(parent.querySelector<HTMLElement>('.welcome')!.hidden).toBe(true);
  });
});
