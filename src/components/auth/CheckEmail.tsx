import { useEffect, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Alert, Button, Card } from '../ui/primitives';
import { Turnstile, captchaRequired } from './Turnstile';
import { toAppError } from '../../lib/errors';
import { useI18n } from '../../i18n';

/** Wait before the "Resend link" button unlocks: 3 minutes. */
export const RESEND_COOLDOWN_SECONDS = 180;

const asClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** "Check your inbox" panel with a rate-limited resend button. */
export function CheckEmail({ email, onResend, onChangeEmail }: {
  email: string;
  onResend: (captchaToken?: string) => Promise<void>;
  onChangeEmail: () => void;
}) {
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [token, setToken] = useState<string>();
  const [status, setStatus] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const { t } = useI18n();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    setBusy(true);
    setStatus(null);
    try {
      await onResend(token);
      setStatus({ tone: 'green', text: t('A new link is on its way.') });
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setStatus({ tone: 'red', text: toAppError(err).message });
    } finally {
      setBusy(false);
      setResetKey((k) => k + 1);
    }
  }

  return (
    <Card className="text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-teal-600"><Icon name="mail" className="h-7 w-7" /></div>
      <h1 className="mt-4 text-2xl font-bold text-navy-900">{t('Check your inbox')}</h1>
      <p className="mt-2 text-slate-600">{t('We sent a secure link to')} <strong className="text-navy-900" dir="ltr">{email}</strong>. {t('Open it in this browser to continue. The link expires in one hour and can be used once.')}</p>
      <p className="mt-2 text-sm text-slate-500">{t("Can't find it? Check your spam or promotions folder.")}</p>
      <div className="mt-6 flex flex-col items-center gap-3">
        {cooldown <= 0 && <Turnstile onToken={setToken} resetKey={resetKey} />}
        <Button variant="secondary" onClick={resend} loading={busy} disabled={cooldown > 0 || (captchaRequired() && !token)}>
          {cooldown > 0 ? t('Resend link in {time}', { time: asClock(cooldown) }) : t('Resend link')}
        </Button>
        <button className="text-sm font-medium text-brand-700 underline" onClick={onChangeEmail}>{t('Use a different email address')}</button>
      </div>
      {status && <div className="mt-4"><Alert tone={status.tone}>{status.text}</Alert></div>}
    </Card>
  );
}
