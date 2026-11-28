import { z } from 'zod';
import { translate } from '../i18n';

/** Mirrors private.clean_full_name() in the database. */
export const fullNameSchema = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'Please enter your full name (at least 2 characters).')
      .max(120, 'Full name must be 120 characters or fewer.')
      .regex(/^\p{L}/u, 'Full name must start with a letter.')
      .refine(
        (v) => !/(https?:|www\.|:\/\/|[<>{}[\]\\/@]|\.(com|net|org|ru|xyz|top|io)\b)/i.test(v),
        'Full name contains characters that are not allowed.',
      ),
  );

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long.')
  .pipe(z.email('Please enter a valid email address.'));

export const registrationSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  acceptPrivacy: z.literal(true, { error: 'You must accept the privacy policy to register.' }),
  notificationsOptIn: z.boolean().default(false),
  // Honeypot: real users never see or fill this field.
  website: z.string().max(0, 'Spam check failed.').optional().default(''),
});

export type RegistrationInput = z.input<typeof registrationSchema>;
export type RegistrationData = z.output<typeof registrationSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  website: z.string().max(0, 'Spam check failed.').optional().default(''),
});

export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    out[key] ??= translate(issue.message);
  }
  return out;
}
