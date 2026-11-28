/** Administrative timezone. Asia/Muscat is UTC+4 all year (no daylight saving). */
export const ADMIN_TIMEZONE = 'Asia/Muscat';
export const ADMIN_UTC_OFFSET = '+04:00';

import { getLang, locale, translate, type Lang } from '../i18n';

const dateTimeOptions: Intl.DateTimeFormatOptions = {
  timeZone: ADMIN_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
};

const dateOptions: Intl.DateTimeFormatOptions = {
  timeZone: ADMIN_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(kind: 'date' | 'datetime', lang: Lang): Intl.DateTimeFormat {
  const key = `${kind}:${lang}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale(lang), kind === 'date' ? dateOptions : dateTimeOptions);
    formatters.set(key, f);
  }
  return f;
}

export function formatDateTime(iso: string | null | undefined, lang: Lang = getLang()): string {
  return iso ? `${formatter('datetime', lang).format(new Date(iso))} (${translate('Muscat', undefined, lang)})` : '';
}

export function formatDate(iso: string | null | undefined, lang: Lang = getLang()): string {
  return iso ? formatter('date', lang).format(new Date(iso)) : '';
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

export function countdownParts(targetMs: number, nowMs: number): CountdownParts {
  const totalMs = Math.max(0, targetMs - nowMs);
  const s = Math.floor(totalMs / 1000);
  return {
    days: Math.floor(s / 86_400),
    hours: Math.floor((s % 86_400) / 3_600),
    minutes: Math.floor((s % 3_600) / 60),
    seconds: s % 60,
    totalMs,
  };
}

/** ISO timestamp -> value for <input type="datetime-local"> in Muscat time. */
export function toMuscatInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const shifted = new Date(new Date(iso).getTime() + 4 * 3_600_000);
  return shifted.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value (Muscat time) -> ISO timestamp with offset. */
export function fromMuscatInput(local: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(local)) throw new Error('Invalid date and time');
  const withSeconds = local.length === 16 ? `${local}:00` : local;
  return `${withSeconds}${ADMIN_UTC_OFFSET}`;
}

/** Offset between the server clock and this device, so countdowns are accurate. */
export function clockSkewMs(serverIso: string, receivedAtMs: number = Date.now()): number {
  return new Date(serverIso).getTime() - receivedAtMs;
}
