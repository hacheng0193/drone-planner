// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { setLang } from '../../src/i18n';
import { MemoryKeyValueStorage } from '../../src/storage/safeStorage';
import { hasAcceptedTerms, recordTermsAccepted, TERMS_VERSION, TermsDialog } from '../../src/ui/terms';

describe('terms acceptance record', () => {
  it('is not accepted until recorded, and remembers which version and when', () => {
    const storage = new MemoryKeyValueStorage();
    expect(hasAcceptedTerms(storage)).toBe(false);
    recordTermsAccepted(storage, new Date('2026-12-25T03:00:00Z'));
    expect(hasAcceptedTerms(storage)).toBe(true);
    expect(JSON.parse(storage.getItem('dp:termsAccepted')!)).toEqual({ version: TERMS_VERSION, at: '2026-12-25T03:00:00.000Z' });
  });

  it('asks again when the terms have changed since', () => {
    const storage = new MemoryKeyValueStorage();
    storage.setItem('dp:termsAccepted', JSON.stringify({ version: '2025-01', at: '2025-01-01T00:00:00.000Z' }));
    expect(hasAcceptedTerms(storage)).toBe(false);
  });

  it('treats a damaged record or blocked storage as not accepted', () => {
    const storage = new MemoryKeyValueStorage();
    storage.setItem('dp:termsAccepted', '1');
    expect(hasAcceptedTerms(storage)).toBe(false);
    storage.setItem('dp:termsAccepted', '{broken');
    expect(hasAcceptedTerms(storage)).toBe(false);
    expect(hasAcceptedTerms({ getItem: () => { throw new Error('blocked'); } })).toBe(false);
    expect(() => recordTermsAccepted({ setItem: () => { throw new Error('blocked'); } })).not.toThrow();
  });
});

describe('TermsDialog', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    setLang('zh-Hant');
  });
  const parts = () => ({
    root: document.querySelector<HTMLElement>('.terms')!,
    check: document.querySelector<HTMLInputElement>('.terms-agree input')!,
    agree: document.querySelector<HTMLButtonElement>('.terms-primary')!,
    decline: document.querySelector<HTMLButtonElement>('.terms-secondary')!,
    declined: document.querySelector<HTMLElement>('.terms-declined')!,
  });

  it('shows the whole text and lets nobody through without ticking the box', async () => {
    const dialog = new TermsDialog();
    let agreed = false;
    void dialog.ask().then(() => { agreed = true; });
    const { root, check, agree } = parts();
    expect(root.hidden).toBe(false);
    expect(root.querySelectorAll('.terms-text h3')).toHaveLength(8);
    expect(root.querySelectorAll('.terms-summary li')).toHaveLength(3);
    expect(agree.disabled).toBe(true);
    agree.click();
    await Promise.resolve();
    expect(agreed).toBe(false);
    expect(root.hidden).toBe(false);

    check.checked = true;
    check.dispatchEvent(new Event('change'));
    expect(agree.disabled).toBe(false);
    agree.click();
    await Promise.resolve();
    expect(agreed).toBe(true);
    expect(root.hidden).toBe(true);
  });

  it('keeps the terms up after a refusal and says why', async () => {
    const dialog = new TermsDialog();
    let agreed = false;
    void dialog.ask().then(() => { agreed = true; });
    const { root, check, agree, decline, declined } = parts();
    check.checked = true;
    check.dispatchEvent(new Event('change'));
    decline.click();
    await Promise.resolve();
    expect(agreed).toBe(false);
    expect(root.hidden).toBe(false);
    expect(declined.hidden).toBe(false);
    expect(check.checked).toBe(false);
    expect(agree.disabled).toBe(true);
  });

  it('cannot be dismissed with Escape while agreement is pending, and holds the page behind it', () => {
    const dialog = new TermsDialog();
    void dialog.ask();
    const app = document.getElementById('app')!;
    expect(app.inert).toBe(true);
    let reached = 0;
    window.addEventListener('keydown', () => { reached++; });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    expect(parts().root.hidden).toBe(false);
    expect(reached).toBe(0);
  });

  it('opens to read again with nothing to decide, and releases the page on close', () => {
    const dialog = new TermsDialog();
    dialog.view();
    const { root } = parts();
    const app = document.getElementById('app')!;
    expect(root.hidden).toBe(false);
    expect(document.querySelector<HTMLElement>('.terms-agree')!.hidden).toBe(true);
    expect(document.querySelector('.terms-secondary')).toBeNull();
    expect(app.inert).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(root.hidden).toBe(true);
    expect(app.inert).toBe(false);
  });
});
