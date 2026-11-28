/** Base path the app is served from, e.g. "/" or "/weekly-education-challenge/". */
export const BASE_PATH: string = import.meta.env.BASE_URL || '/';

/** Router basename without the trailing slash ("" at the root). */
export const ROUTER_BASENAME = BASE_PATH.replace(/\/+$/, '');

/** Absolute URL of an in-app route, used for email redirect links. */
export function appUrl(route: string, origin: string = window.location.origin): string {
  const clean = route.replace(/^\/+/, '');
  return `${origin}${BASE_PATH}${clean}`;
}

/** Only allow redirects to in-app paths (prevents open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}
