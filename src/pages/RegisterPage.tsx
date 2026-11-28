import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { registrationSchema, fieldErrors, type FieldErrors } from '../lib/validation';
import { registerParticipant } from '../services/auth';
import { toAppError } from '../lib/errors';
import { useAuth } from '../hooks/useAuth';
import { Container } from '../components/layout/Layout';
import { Alert, Button, Card, Field, Input } from '../components/ui/primitives';
import { Turnstile, captchaRequired } from '../components/auth/Turnstile';
import { CheckEmail } from '../components/auth/CheckEmail';
import { useI18n } from '../i18n';

export function RegisterPage() {
  const { user } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', acceptPrivacy: false, notificationsOptIn: false, website: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [token, setToken] = useState<string>();
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const { t } = useI18n();

  if (user) return <Navigate to="/quiz" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = registrationSchema.safeParse(form);
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
    setErrors({});
    if (captchaRequired() && !token) { setFormError(t('Please complete the bot check.')); return; }
    setBusy(true);
    try {
      await registerParticipant(parsed.data, token);
      setSentTo(parsed.data.email);
    } catch (err) {
      setFormError(toAppError(err).message);
    } finally {
      setBusy(false);
      setResetKey((k) => k + 1);
    }
  }

  if (sentTo) {
    const data = registrationSchema.parse(form);
    return (
      <Container className="max-w-xl">
        <CheckEmail email={sentTo} onResend={(tok) => registerParticipant(data, tok)} onChangeEmail={() => setSentTo(null)} />
      </Container>
    );
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Container className="max-w-xl">
      <Card>
        <h1 className="text-2xl font-bold text-navy-900">{t('Join the challenge')}</h1>
        <p className="mt-1 text-slate-600">{t("Register with your name and email. No password needed: we'll email you a secure link.")}</p>
        <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
          <Field label={t('Full name')} htmlFor="fullName" error={errors.fullName}>
            <Input id="fullName" autoComplete="name" value={form.fullName} invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? 'fullName-error' : undefined}
              onChange={(e) => set('fullName', e.target.value)} maxLength={120} required />
          </Field>
          <Field label={t('Email address')} htmlFor="email" error={errors.email}>
            <Input id="email" dir="ltr" type="email" autoComplete="email" inputMode="email" value={form.email} invalid={!!errors.email}
              aria-describedby={errors.email ? 'email-error' : undefined}
              onChange={(e) => set('email', e.target.value)} maxLength={254} required />
          </Field>
          {/* Honeypot field: hidden from people, often filled in by bots. */}
          <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input id="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set('website', e.target.value)} />
          </div>
          <div className="space-y-3">
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-navy-100 text-brand-600" checked={form.acceptPrivacy}
                onChange={(e) => set('acceptPrivacy', e.target.checked)} aria-describedby={errors.acceptPrivacy ? 'acceptPrivacy-error' : undefined} />
              <span>{t('I have read and accept the')} <Link to="/privacy" target="_blank" className="font-semibold text-brand-700 underline">{t('privacy policy')}</Link>. <span className="text-red-700">*</span></span>
            </label>
            {errors.acceptPrivacy && <p id="acceptPrivacy-error" className="text-sm text-red-700">{errors.acceptPrivacy}</p>}
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-navy-100 text-brand-600" checked={form.notificationsOptIn}
                onChange={(e) => set('notificationsOptIn', e.target.checked)} />
              <span>{t('Optional: email me when a new weekly challenge opens. You can change this at any time.')}</span>
            </label>
          </div>
          <Turnstile onToken={setToken} resetKey={resetKey} />
          {formError && <Alert tone="red">{formError}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>{t('Send my verification link')}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">{t('Already registered?')} <Link to="/sign-in" className="font-semibold text-brand-700 underline">{t('Sign in')}</Link></p>
      </Card>
    </Container>
  );
}
