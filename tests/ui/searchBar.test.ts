// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchBar } from '../../src/ui/searchBar';

beforeEach(() => localStorage.clear());

describe('SearchBar help', () => {
  it('explains how to copy a coordinate-bearing Google Maps URL and can be hidden and reopened', () => {
    const parent = document.createElement('div');
    new SearchBar(parent, undefined, vi.fn());
    const help = parent.querySelector<HTMLElement>('.search-help-body')!;
    const button = parent.querySelector<HTMLButtonElement>('.search-help-toggle')!;
    expect(help.hidden).toBe(true);
    expect(help.textContent).toContain('Google 地圖');
    expect(help.textContent).toContain('網址列');
    expect(help.textContent).toContain('經緯度');
    expect(help.textContent).toContain('短網址');
    expect(button.textContent).toBe('顯示介紹');
    button.click();
    expect(help.hidden).toBe(false);
    expect(button.textContent).toBe('隱藏介紹');
    button.click();
    expect(help.hidden).toBe(true);
    expect(button.textContent).toBe('顯示介紹');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    expect(help.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('SearchBar help memory', () => {
  it('remembers that the help was hidden so it does not cover the view on every visit', () => {
    localStorage.clear();
    const first = document.createElement('div');
    new SearchBar(first, undefined, vi.fn());
    first.querySelector<HTMLButtonElement>('.search-help-toggle')!.click();
    first.querySelector<HTMLButtonElement>('.search-help-toggle')!.click();

    const second = document.createElement('div');
    new SearchBar(second, undefined, vi.fn());
    expect(second.querySelector<HTMLElement>('.search-help-body')!.hidden).toBe(true);
    expect(second.querySelector<HTMLButtonElement>('.search-help-toggle')!.textContent).toBe('顯示介紹');
  });
});

describe('SearchBar working cue', () => {
  it('lights the field from submit until the drone has arrived, and marks it busy', async () => {
    const parent = document.createElement('div');
    let arrive!: () => void;
    const onLocate = vi.fn(() => new Promise<void>((resolve) => { arrive = resolve; }));
    new SearchBar(parent, undefined, onLocate);
    const form = parent.querySelector<HTMLFormElement>('form.search')!;
    const beam = form.querySelector<HTMLElement>('.beam')!;
    expect(beam.getAttribute('aria-hidden')).toBe('true');
    expect(beam.classList.contains('on')).toBe(false);

    form.querySelector('input')!.value = '25.0339, 121.5645';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(onLocate).toHaveBeenCalled());
    expect(beam.classList.contains('on')).toBe(true);
    expect(form.getAttribute('aria-busy')).toBe('true');

    arrive();
    await vi.waitFor(() => expect(beam.classList.contains('on')).toBe(false));
    expect(form.hasAttribute('aria-busy')).toBe(false);
  });

  it('ends the cue when the search fails', async () => {
    const parent = document.createElement('div');
    new SearchBar(parent, undefined, vi.fn(() => Promise.reject(new Error('offline'))));
    const form = parent.querySelector<HTMLFormElement>('form.search')!;
    form.querySelector('input')!.value = '25.0339, 121.5645';
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(form.hasAttribute('aria-busy')).toBe(false));
    expect(form.querySelector('.beam')!.classList.contains('on')).toBe(false);
  });
});
