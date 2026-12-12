import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error: plain ESM build script without type declarations
import { collectStrings } from '../../scripts/i18n-strings.mjs';
import { AR } from '../../src/i18n/ar';
import { getLang, optionLetter, pickText, setLang, translate } from '../../src/i18n';
import { formatDateTime } from '../../src/lib/time';
import { toAppError } from '../../src/lib/errors';

afterEach(() => setLang('en'));

describe('default language', () => {
  async function freshLang(saved: string | null, search = '') {
    if (saved === null) localStorage.removeItem('wekc.lang');
    else localStorage.setItem('wekc.lang', saved);
    window.history.replaceState(null, '', `/${search}`);
    vi.resetModules();
    const mod = await import('../../src/i18n');
    window.history.replaceState(null, '', '/');
    return mod;
  }

  it('opens in Arabic, right-to-left, for a first-time visitor', async () => {
    const { getLang, DEFAULT_LANG } = await freshLang(null);
    expect(DEFAULT_LANG).toBe('ar');
    expect(getLang()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
  });

  it('remembers a visitor who chose English', async () => {
    expect((await freshLang('en')).getLang()).toBe('en');
  });

  it('follows ?lang=en in the link', async () => {
    expect((await freshLang(null, '?lang=en')).getLang()).toBe('en');
  });
});

describe('Arabic translation', () => {
  it('has an Arabic entry for every participant-facing string', () => {
    const missing = (collectStrings() as string[]).filter((s) => !(s in AR));
    expect(missing).toEqual([]);
  });

  it('keeps the same placeholders in both languages', () => {
    for (const [en, ar] of Object.entries(AR)) {
      const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(names(ar), en).toEqual(names(en));
    }
  });

  it('switches language, direction and fills placeholders', () => {
    setLang('ar');
    expect(getLang()).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(translate('Question {n} of {total}', { n: 2, total: 5 })).toBe('السؤال 2 من 5');
    expect(optionLetter(1)).toBe('ب');
    setLang('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(translate('Question {n} of {total}', { n: 2, total: 5 })).toBe('Question 2 of 5');
  });

  it('falls back to English when content has no Arabic version', () => {
    expect(pickText('English', 'عربي', 'ar')).toBe('عربي');
    expect(pickText('English', null, 'ar')).toBe('English');
    expect(pickText('English', '  ', 'ar')).toBe('English');
    expect(pickText('English', 'عربي', 'en')).toBe('English');
    expect(translate('A sentence nobody translated', undefined, 'ar')).toBe('A sentence nobody translated');
  });

  it('formats dates and server errors in Arabic', () => {
    setLang('ar');
    expect(formatDateTime('2026-11-22T06:00:00Z')).toContain('بتوقيت مسقط');
    expect(formatDateTime('2026-11-22T06:00:00Z')).toMatch(/10:00/);
    expect(toAppError({ message: 'This quiz has closed' }).message).toBe('أُغلق هذا الاختبار');
  });
});
