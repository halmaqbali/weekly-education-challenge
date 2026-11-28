import { useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { signInSchema, fieldErrors } from '../lib/validation';
import { sendSignInLink } from '../services/auth';
import { toAppError } from '../lib/errors';
import { safeNextPath } from '../lib/paths';
import { useAuth } from '../hooks/useAuth';
import { Container } from '../components/layout/Layout';
import { Alert, Button, Card, Field, Input } from '../components/ui/primitives';
import { Turnstile, captchaRequired } from '../components/auth/Turnstile';
import { CheckEmail } from '../components/auth/CheckEmail';
import { useI18n } from '../i18n';

export function SignInPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'), '/dashboard');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string>();
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const { t } = useI18n();

  if (user) return <Navigate to={next} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsRegistration(false);
    const parsed = signInSchema.safeParse({ email, website });
    if (!parsed.success) { setError(fieldErrors(parsed.error).email ?? t('Please check your email address.')); return; }
    if (captchaRequired() && !token) { setError(t('Please complete the bot check.')); return; }
    setBusy(true);
    try {
      await sendSignInLink(parsed.data.email, token, next);
      setSentTo(parsed.data.email);
    } catch (err) {
      const appErr = toAppError(err);
      setNeedsRegistration(appErr.code === 'otp_disabled');
      setError(appErr.message);
    } finally {
      setBusy(false);
      setResetKey((k) => k + 1);
    }
  }

  if (sentTo) {
    return (
      <Container className="max-w-xl">
        <CheckEmail email={sentTo} onResend={(tok) => sendSignInLink(sentTo, tok, next)} onChangeEmail={() => setSentTo(null)} />
      </Container>
    );
  }

  return (
    <Container className="max-w-xl">
      <Card>
        <h1 className="text-2xl font-bold text-navy-900">{t('Welcome back')}</h1>
        <p className="mt-1 text-slate-600">{t("Enter the email you registered with and we'll send you a magic sign-in link.")}</p>
        <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
          <Field label={t('Email address')} htmlFor="email">
            <Input id="email" dir="ltr" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required />
          </Field>
          <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>
          <Turnstile onToken={setToken} resetKey={resetKey} />
          {error && (
            <Alert tone="red">
              {error}
              {needsRegistration && <> <Link to="/register" className="font-semibold underline">{t('Register now')}</Link></>}
            </Alert>
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy}>{t('Email me a sign-in link')}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">{t('New here?')} <Link to="/register" className="font-semibold text-brand-700 underline">{t('Create your free account')}</Link></p>
      </Card>
    </Container>
  );
}
