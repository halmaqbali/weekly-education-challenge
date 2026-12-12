import { useSyncExternalStore } from 'react';
import { AR } from './ar';

/**
 * Two languages: English (source text) and Arabic.
 *
 * Interface text is written in English in the components and wrapped in t().
 * The Arabic dictionary maps each English string to its translation, so a
 * missing entry falls back to English instead of showing a blank.
 * Placeholders use {name} and are filled from the vars argument.
 */
export type Lang = 'en' | 'ar';
export const LANGS: Lang[] = ['en', 'ar'];
const STORAGE_KEY = 'wekc.lang';
export const DEFAULT_LANG: Lang = 'ar';

function initialLang(): Lang {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (fromUrl === 'ar' || fromUrl === 'en') return fromUrl;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // Storage can be unavailable (private mode); fall through.
  }
  // Arabic is the default for first-time visitors; English only when chosen.
  return DEFAULT_LANG;
}

let current: Lang = typeof window === 'undefined' ? DEFAULT_LANG : initialLang();
const listeners = new Set<() => void>();

function applyToDocument(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = translate('Weekly Education Knowledge Challenge', undefined, lang);
}
applyToDocument(current);

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try { window.localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  applyToDocument(lang);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Translates English source text into the current (or given) language. */
export function translate(text: string, vars?: Vars, lang: Lang = current): string {
  const base = lang === 'ar' ? (AR[text] ?? text) : text;
  return fill(base, vars);
}

/** Chooses the Arabic version of database content when it exists. */
export function pickText(en: string | null | undefined, ar: string | null | undefined, lang: Lang = current): string {
  return lang === 'ar' && ar && ar.trim() ? ar : (en ?? '');
}

export function locale(lang: Lang = current): string {
  // Latin digits in Arabic too: clearer for scores, dates and countdowns across the Gulf.
  return lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB';
}

export function useI18n() {
  const lang = useSyncExternalStore(subscribe, getLang, () => DEFAULT_LANG);
  return {
    lang,
    dir: lang === 'ar' ? ('rtl' as const) : ('ltr' as const),
    setLang,
    t: (text: string, vars?: Vars) => translate(text, vars, lang),
    pick: (en: string | null | undefined, ar: string | null | undefined) => pickText(en, ar, lang),
  };
}

const LETTERS: Record<Lang, string[]> = { en: ['A', 'B', 'C', 'D'], ar: ['أ', 'ب', 'ج', 'د'] };
/** Answer letter for an option position (0-based). */
export function optionLetter(index: number, lang: Lang = current): string {
  return LETTERS[lang][index] ?? String(index + 1);
}
