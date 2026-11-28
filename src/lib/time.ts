/** Administrative timezone. Asia/Muscat is UTC+4 all year (no daylight saving). */
export const ADMIN_TIMEZONE = 'Asia/Muscat';
export const ADMIN_UTC_OFFSET = '+04:00';

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: ADMIN_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: ADMIN_TIMEZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? `${dateTimeFormat.format(new Date(iso))} (Muscat)` : '';
}

export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormat.format(new Date(iso)) : '';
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
