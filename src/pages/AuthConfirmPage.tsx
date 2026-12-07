import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { verifyEmailToken } from '../services/auth';
import { toAppError } from '../lib/errors';
import { safeNextPath } from '../lib/paths';
import { supabase } from '../lib/supabase';
import { Container } from '../components/layout/Layout';
import { Alert, Button, ButtonLink, Card, Spinner } from '../components/ui/primitives';
import { translate, useI18n } from '../i18n';

type State =
  | { kind: 'confirm' }
  | { kind: 'verifying' }
  | { kind: 'expired'; message: string }
  | { kind: 'error'; message: string };

/** Reads error details Supabase may put in the query string or URL fragment. */
function readLinkError(params: URLSearchParams): { code: string | null; description: string | null } {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return {
    code: params.get('error_code') ?? hash.get('error_code') ?? params.get('error') ?? hash.get('error'),
    description: params.get('error_description') ?? hash.get('error_description'),
  };
}

function expiredOrError(err: unknown): State {
  const e = toAppError(err);
  if (e.code === 'otp_expired' || /expired|invalid|missing/i.test(e.message)) {
    return { kind: 'expired', message: translate('This link has expired or has already been used.') };
  }
  return { kind: 'error', message: e.message };
}

/**
 * Landing page for verification and sign-in links.
 *
 * The email templates link here with `token_hash`. Email security scanners
 * (for example Microsoft Outlook Safe Links) open every link in a message
 * before the person does. Sign-in tokens work only once, so the page never
 * uses the token on load: the person has to press "Confirm" first. Scanners
 * do not press buttons, so the token is still valid for the real person.
 *
 * With Supabase's default templates the link returns with a PKCE `code`,
 * which must be opened in the browser that requested it.
 */
export function AuthConfirmPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const tokenHash = params.get('token_hash');
  const linkError = readLinkError(params);
  const [state, setState] = useState<State>(() =>
    tokenHash && !linkError.code ? { kind: 'confirm' } : { kind: 'verifying' },
  );
  const ran = useRef(false);
  const next = safeNextPath(params.get('next'), '/quiz');
  const isSignup = params.get('type') === 'signup';
  const { t } = useI18n();

  // Links without token_hash (errors, default templates) are handled on load.
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (linkError.code) {
      const expired = /expired|otp_expired|access_denied/i.test(linkError.code);
      setState(expired
        ? { kind: 'expired', message: translate('This link has expired or has already been used.') }
        : { kind: 'error', message: linkError.description ?? translate('This link is not valid.') });
      return;
    }
    if (tokenHash) return; // Wait for the person to press Confirm.

    async function run() {
      try {
        // Default Supabase templates: the link goes through Supabase's verify
        // endpoint and comes back with ?code=... (PKCE, exchanged by supabase-js
        // during initialisation) or, for older links, #access_token=...
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          const accessToken = hash.get('access_token');
          const refreshToken = hash.get('refresh_token');
          if (accessToken && refreshToken) {
            const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
            if (error) throw error;
          } else if (params.get('code')) {
            setState({
              kind: 'error',
              message: translate('Please open the link on the same device and in the same browser where you requested it. If you did, request a new link.'),
            });
            return;
          } else {
            throw new Error('missing');
          }
        }
        navigate(next, { replace: true });
      } catch (err) {
        setState(expiredOrError(err));
      }
    }
    void run();
  }, []);

  async function confirm() {
    if (!tokenHash || state.kind !== 'confirm') return;
    setState({ kind: 'verifying' });
    try {
      await verifyEmailToken(tokenHash);
      navigate(next, { replace: true });
    } catch (err) {
      setState(expiredOrError(err));
    }
  }

  return (
    <Container className="max-w-xl">
      <Card className="text-center">
        {state.kind === 'confirm' && (
          <div className="flex flex-col items-center gap-4 py-4">
            <h1 className="text-2xl font-bold text-navy-900">{isSignup ? t('Confirm your email address') : t('Confirm sign-in')}</h1>
            <p className="text-slate-600">{t('Press the button below to finish signing in.')}</p>
            <Button size="lg" onClick={() => void confirm()}>{isSignup ? t('Confirm and start') : t('Confirm and sign in')}</Button>
            <p className="text-sm text-slate-500">{t('This extra step stops email security scanners from using up your link before you do.')}</p>
          </div>
        )}
        {state.kind === 'verifying' && (
          <div className="flex flex-col items-center gap-3 py-8 text-navy-700" role="status">
            <Spinner className="h-8 w-8" />
            <p className="font-semibold">{t('Verifying your link…')}</p>
          </div>
        )}
        {(state.kind === 'expired' || state.kind === 'error') && (
          <>
            <h1 className="text-2xl font-bold text-navy-900">{state.kind === 'expired' ? t('Link expired') : t('We could not sign you in')}</h1>
            <div className="mt-4"><Alert tone={state.kind === 'expired' ? 'amber' : 'red'}>{state.message}</Alert></div>
            <p className="mt-4 text-slate-600">{t('Links expire after one hour and work only once. Request a fresh link to continue.')}</p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <ButtonLink to={`/sign-in?next=${encodeURIComponent(next)}`}>{t('Send a new sign-in link')}</ButtonLink>
              <ButtonLink to="/register" variant="secondary">{t('Register')}</ButtonLink>
            </div>
            <p className="mt-4 text-sm"><Link to="/" className="text-brand-700 underline">{t('Back to home')}</Link></p>
          </>
        )}
      </Card>
    </Container>
  );
}
