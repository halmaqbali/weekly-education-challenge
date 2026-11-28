import { supabase } from '../lib/supabase';
import { toAppError } from '../lib/errors';
import { appUrl } from '../lib/paths';
import type { RegistrationData } from '../lib/validation';

export const PRIVACY_POLICY_VERSION = '1.0';

/** Where magic links land. The email template appends token_hash and type. */
export function confirmUrl(next = '/quiz'): string {
  return `${appUrl('auth/confirm')}?next=${encodeURIComponent(next)}`;
}

/**
 * Registers a participant and emails a verification (magic) link.
 * No password is used. Bot protection: Supabase Auth verifies the captcha
 * token server-side and applies its own email rate limits.
 */
export async function registerParticipant(data: RegistrationData, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: data.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: confirmUrl('/quiz'),
      captchaToken,
      data: {
        full_name: data.fullName,
        privacy_accepted: true,
        privacy_policy_version: PRIVACY_POLICY_VERSION,
        notifications_opt_in: data.notificationsOptIn,
      },
    },
  });
  if (error) throw toAppError(error);
}

/** Sends a sign-in link to an existing participant (never creates accounts). */
export async function sendSignInLink(email: string, captchaToken?: string, next = '/dashboard'): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: confirmUrl(next), captchaToken },
  });
  if (error) throw toAppError(error);
}

/** Exchanges the token from an emailed link for a session. */
export async function verifyEmailToken(tokenHash: string, type: 'email' | 'magiclink' | 'signup' = 'email'): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type === 'signup' || type === 'magiclink' ? 'email' : type });
  if (error) throw toAppError(error);
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
