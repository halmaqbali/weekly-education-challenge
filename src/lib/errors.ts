import { translate } from '../i18n';

/** Turns Supabase / PostgREST / Auth errors into friendly, safe messages. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

const AUTH_MESSAGES: Record<string, string> = {
  over_email_send_rate_limit: 'Too many emails have been requested. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a few minutes and try again.',
  otp_expired: 'This link has expired or has already been used. Request a new one below.',
  captcha_failed: 'The bot check failed. Please complete it again.',
  otp_disabled: 'We could not find an account for that email address. Please register first.',
  signup_disabled: 'New registrations are currently closed.',
  email_address_invalid: 'Please enter a valid email address.',
  validation_failed: 'Please check the details you entered.',
};

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = (err ?? {}) as ErrorLike;
  const code = e.code;
  if (code && AUTH_MESSAGES[code]) return new AppError(translate(AUTH_MESSAGES[code]), code, e.status);

  const msg = e.message ?? 'Something went wrong. Please try again.';
  if (/Signups not allowed for otp/i.test(msg)) return new AppError(translate(AUTH_MESSAGES.otp_disabled!), 'otp_disabled', 400);
  if (/Database error saving new user/i.test(msg)) {
    return new AppError(translate('We could not create your account. Please check your name contains only letters and spaces.'), 'signup_failed', 400);
  }
  if (/JWT expired|invalid JWT/i.test(msg)) return new AppError(translate('Your session has expired. Please sign in again.'), 'session_expired', 401);
  if (/Failed to fetch|NetworkError/i.test(msg)) {
    return new AppError(translate('We could not reach the server. Check your connection and try again.'), 'network', 0);
  }
  // PostgREST forwards our own RAISE messages, which are written for users.
  return new AppError(translate(msg), code, e.status);
}
