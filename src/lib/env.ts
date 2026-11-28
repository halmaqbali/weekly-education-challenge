/**
 * Public runtime configuration. Only values that are safe to expose in a
 * browser belong here (all VITE_ variables are bundled into the site).
 */
function read(name: string): string {
  const value = (import.meta.env as Record<string, string | undefined>)[name];
  return typeof value === 'string' ? value.trim() : '';
}

export const env = {
  supabaseUrl: read('VITE_SUPABASE_URL'),
  supabaseKey: read('VITE_SUPABASE_PUBLISHABLE_KEY'),
  turnstileSiteKey: read('VITE_TURNSTILE_SITE_KEY'),
  organiserName: read('VITE_ORGANISER_NAME') || 'the Weekly Education Knowledge Challenge team',
  contactEmail: read('VITE_CONTACT_EMAIL'),
} as const;

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseKey);

/** True for publishable keys and legacy anon JWTs; false for any secret key. */
export function isPublishableKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return false;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string };
      return payload.role === 'anon';
    } catch {
      return false;
    }
  }
  return true;
}

if (env.supabaseKey && !isPublishableKey(env.supabaseKey)) {
  // Fail loudly: a secret key must never be shipped to browsers.
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be the publishable (anon) key, not a secret key.');
}
