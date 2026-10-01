import { en } from './en';
import { zhHant, type MessageKey } from './zh-Hant';

export type Lang = 'zh-Hant' | 'en';
export type { MessageKey };

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { 'zh-Hant': zhHant, en };
const LANG_KEY = 'dp:lang';

// Defaults to Traditional Chinese (the original UI language); main() applies the stored or chosen language at startup.
let current: Lang = 'zh-Hant';

export const isLang = (v: unknown): v is Lang => v === 'zh-Hant' || v === 'en';

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  current = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-Hant';
    document.title = t('app.title');
  }
}

/** Looks a message up in the current language and fills `{name}` placeholders. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const text = MESSAGES[current][key];
  return params ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m)) : text;
}

/** First guess for visitors who have not chosen yet (used for errors that occur before the picker is answered). */
export function detectLang(languages: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages): Lang {
  return languages.some((l) => l.toLowerCase().startsWith('zh')) ? 'zh-Hant' : 'en';
}

export function readLang(storage: Pick<Storage, 'getItem'>): Lang | null {
  try {
    const v = storage.getItem(LANG_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

export function writeLang(storage: Pick<Storage, 'setItem'>, lang: Lang): void {
  try {
    storage.setItem(LANG_KEY, lang);
  } catch {
    // Not remembering the choice only means the picker shows again next time.
  }
}
