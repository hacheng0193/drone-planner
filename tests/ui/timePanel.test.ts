// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { TimePanel } from '../../src/ui/timePanel';

const TAIPEI = { lat: 25.0339, lon: 121.5645 };

function panel(initial: Date) {
  const onChange = vi.fn();
  const parent = document.createElement('div');
  const p = new TimePanel(parent, onChange, initial, TAIPEI);
  const date = parent.querySelector<HTMLInputElement>('.tp-date')!;
  const slider = parent.querySelector<HTMLInputElement>('.tp-slider')!;
  return { p, onChange, date, slider };
}

describe('TimePanel', () => {
  it('toggles scene shadows from the time controls and reports the current state', () => {
    const parent = document.createElement('div');
    const onShadowsChange = vi.fn();
    new TimePanel(parent, vi.fn(), new Date('2026-06-21T06:00:00Z'), TAIPEI, { enabled: true, onChange: onShadowsChange });
    const button = parent.querySelector<HTMLButtonElement>('.tp-shadows')!;
    expect(button.textContent).toContain('陰影：開');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(onShadowsChange).toHaveBeenLastCalledWith(false);
    expect(button.textContent).toContain('陰影：關');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    expect(onShadowsChange).toHaveBeenLastCalledWith(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('starts in the location time zone so the instant is not shifted', () => {
    const { p, slider } = panel(new Date('2026-06-21T06:00:00Z'));
    expect(p.getInstant().toISOString()).toBe('2026-06-21T06:00:00.000Z');
    expect(slider.value).toBe('840'); // 14:00 in Taipei
    p.setLocation(TAIPEI.lat, TAIPEI.lon, 'wallTime');
    expect(p.getInstant().toISOString()).toBe('2026-06-21T06:00:00.000Z');
  });

  it('ignores partially typed dates with implausible years', () => {
    const { p, date } = panel(new Date('2026-06-21T06:00:00Z'));
    date.value = '0002-06-21';
    date.dispatchEvent(new Event('change'));
    expect(p.getInstant().toISOString()).toBe('2026-06-21T06:00:00.000Z');
    date.value = '2027-06-21';
    date.dispatchEvent(new Event('change'));
    expect(p.getInstant().toISOString()).toBe('2027-06-21T06:00:00.000Z');
  });

  it('keeps focus in the date field while typing', () => {
    const { date } = panel(new Date('2026-06-21T06:00:00Z'));
    document.body.append(date);
    date.focus();
    date.value = '2027-06-21';
    date.dispatchEvent(new Event('change'));
    expect(document.activeElement).toBe(date);
  });
});

describe('TimePanel in a DST gap', () => {
  it('shows the real local time instead of a wall time that does not exist', () => {
    const parent = document.createElement('div');
    const p = new TimePanel(parent, vi.fn(), new Date('2026-03-08T17:00:00Z'), { lat: 40.71, lon: -74.0 });
    const slider = parent.querySelector<HTMLInputElement>('.tp-slider')!;
    slider.value = '150'; // 02:30 is skipped in New York on 2026-03-08
    slider.dispatchEvent(new Event('input'));
    const clock = parent.querySelector('.tp-clock')!.textContent!;
    expect(clock).not.toContain('02:30');
    expect(clock).toMatch(/0[13]:30/);
    expect(p.getInstant().toISOString()).toMatch(/^2026-03-08T0[67]:30/);
  });
});
