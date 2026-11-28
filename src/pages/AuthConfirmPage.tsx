import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { verifyEmailToken } from '../services/auth';
import { toAppError } from '../lib/errors';
import { safeNextPath } from '../lib/paths';
import { supabase } from '../lib/supabase';
import { Container } from '../components/layout/Layout';
import { Alert, ButtonLink, Card, Spinner } from '../components/ui/primitives';
import { translate, useI18n } from '../i18n';

type State = { kind: 'verifying' } | { kind: 'expired'; message: string } | { kind: 'error'; message: string };

/** Reads error details Supabase may put in the query string or URL fragment. */
function readLinkError(params: URLSearchParams): { code: string | null; description: string | null } {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return {
    code: params.get('error_code') ?? hash.get('error_code') ?? params.get('error') ?? hash.get('error'),
    description: params.get('error_description') ?? hash.get('error_description'),
  };
}

/**
 * Landing page for verification and sign-in links. The email template sends
 * `token_hash` so the link works on any device (no PKCE verifier needed).
 * With Supabase's default templates the link returns with a PKCE `code`,
 * which must be opened in the browser that requested it.
 */
export function AuthConfirmPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ kind: 'verifying' });
  const ran = useRef(false);
  const next = safeNextPath(params.get('next'), '/quiz');
  const { t } = useI18n();

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const tokenHash = params.get('token_hash');
    const linkError = readLinkError(params);

    async function run() {
      if (linkError.code) {
        const expired = /expired|otp_expired|access_denied/i.test(linkError.code);
        setState(expired
          ? { kind: 'expired', message: translate('This link has expired or has already been used.') }
          : { kind: 'error', message: linkError.description ?? translate('This link is not valid.') });
        return;
      }
      try {
        if (tokenHash) {
          // Custom templates: token_hash links work on any device.
          await verifyEmailToken(tokenHash);
        } else {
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
        }
        navigate(next, { replace: true });
      } catch (err) {
        const e = toAppError(err);
        if (e.code === 'otp_expired' || /expired|invalid|missing/i.test(e.message)) {
          setState({ kind: 'expired', message: translate('This link has expired or has already been used.') });
        } else {
          setState({ kind: 'error', message: e.message });
        }
      }
    }
    void run();
  }, [navigate, next, params]);

  return (
    <Container className="max-w-xl">
      <Card className="text-center">
        {state.kind === 'verifying' && (
          <div className="flex flex-col items-center gap-3 py-8 text-navy-700" role="status">
            <Spinner className="h-8 w-8" />
            <p className="font-semibold">{t('Verifying your link…')}</p>
          </div>
        )}
        {state.kind !== 'verifying' && (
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
