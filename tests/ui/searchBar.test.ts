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
