import { afterEach, describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { detectLang, getLang, readLang, setLang, t, writeLang } from '../src/i18n';
import { zhHant } from '../src/i18n/zh-Hant';
import { MemoryKeyValueStorage } from '../src/storage/safeStorage';

afterEach(() => setLang('zh-Hant'));

describe('i18n', () => {
  it('has the same keys and placeholders in every language', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zhHant).sort());
    const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(zhHant) as (keyof typeof zhHant)[]) expect(params(en[key]), key).toEqual(params(zhHant[key]));
  });

  it('translates and fills placeholders in the current language', () => {
    expect(t('film.thumbAlt', { n: 2 })).toBe('收藏 2');
    setLang('en');
    expect(getLang()).toBe('en');
    expect(t('film.thumbAlt', { n: 2 })).toBe('Shot 2');
  });

  it('guesses Chinese for zh browsers and English otherwise', () => {
    expect(detectLang(['zh-TW', 'en'])).toBe('zh-Hant');
    expect(detectLang(['en-US'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });

  it('remembers the choice and ignores junk', () => {
    const storage = new MemoryKeyValueStorage();
    expect(readLang(storage)).toBeNull();
    writeLang(storage, 'en');
    expect(readLang(storage)).toBe('en');
    storage.setItem('dp:lang', 'fr');
    expect(readLang(storage)).toBeNull();
  });
});
