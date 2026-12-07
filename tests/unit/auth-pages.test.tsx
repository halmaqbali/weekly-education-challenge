import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const authState = vi.hoisted(() => ({ value: { user: null as null | { id: string }, session: null, isAdmin: false, loading: false } }));
vi.mock('../../src/hooks/useAuth', () => ({ useAuth: () => authState.value, AuthProvider: ({ children }: { children: unknown }) => children }));

const authService = vi.hoisted(() => ({
  registerParticipant: vi.fn(),
  sendSignInLink: vi.fn(),
  verifyEmailToken: vi.fn(),
  signOut: vi.fn(),
  confirmUrl: (n: string) => `http://localhost/auth/confirm?next=${n}`,
  PRIVACY_POLICY_VERSION: '1.0',
}));
vi.mock('../../src/services/auth', () => authService);
const sessionState = vi.hoisted(() => ({ value: null as null | { user: { id: string } } }));
vi.mock('../../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: sessionState.value } }), setSession: vi.fn() } } }));

import { RegisterPage } from '../../src/pages/RegisterPage';
import { SignInPage } from '../../src/pages/SignInPage';
import { AuthConfirmPage } from '../../src/pages/AuthConfirmPage';
import { RequireAdmin } from '../../src/components/layout/guards';
import { AppError } from '../../src/lib/errors';

const renderAt = (path: string, element: React.ReactNode, routePath = '*') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={element} />
        <Route path="/quiz" element={<p>Quiz page</p>} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  authState.value = { user: null, session: null, isAdmin: false, loading: false };
  sessionState.value = null;
});

describe('registration', () => {
  it('validates the form before sending anything', async () => {
    renderAt('/register', <RegisterPage />);
    await userEvent.click(screen.getByRole('button', { name: /send my verification link/i }));
    expect(await screen.findByText(/please enter your full name/i)).toBeInTheDocument();
    expect(screen.getByText(/valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/must accept the privacy policy/i)).toBeInTheDocument();
    expect(authService.registerParticipant).not.toHaveBeenCalled();
  });

  it('sends a verification link with name, consent and opt-in, then asks to check the inbox', async () => {
    authService.registerParticipant.mockResolvedValue(undefined);
    renderAt('/register', <RegisterPage />);
    await userEvent.type(screen.getByLabelText(/full name/i), 'Maryam Al Hinai');
    await userEvent.type(screen.getByLabelText(/email address/i), 'Maryam@Example.org');
    await userEvent.click(screen.getByRole('checkbox', { name: /privacy policy/i }));
    await userEvent.click(screen.getByRole('checkbox', { name: /email me when/i }));
    await userEvent.click(screen.getByRole('button', { name: /send my verification link/i }));
    expect(await screen.findByRole('heading', { name: /check your inbox/i })).toBeInTheDocument();
    expect(authService.registerParticipant).toHaveBeenCalledWith(
      expect.objectContaining({ fullName: 'Maryam Al Hinai', email: 'maryam@example.org', acceptPrivacy: true, notificationsOptIn: true }),
      undefined,
    );
    expect(screen.getByRole('button', { name: /resend link in/i })).toBeDisabled();
  });

  it('shows rate-limit errors from the server', async () => {
    authService.registerParticipant.mockRejectedValue(new AppError('Too many emails have been requested.', 'over_email_send_rate_limit'));
    renderAt('/register', <RegisterPage />);
    await userEvent.type(screen.getByLabelText(/full name/i), 'Ali Said');
    await userEvent.type(screen.getByLabelText(/email address/i), 'ali@example.org');
    await userEvent.click(screen.getByRole('checkbox', { name: /privacy policy/i }));
    await userEvent.click(screen.getByRole('button', { name: /send my verification link/i }));
    expect(await screen.findByText(/too many emails/i)).toBeInTheDocument();
  });
});

describe('returning participant sign-in', () => {
  it('emails a magic link without creating an account', async () => {
    authService.sendSignInLink.mockResolvedValue(undefined);
    renderAt('/sign-in?next=/quiz', <SignInPage />);
    await userEvent.type(screen.getByLabelText(/email address/i), 'returning@example.org');
    await userEvent.click(screen.getByRole('button', { name: /email me a sign-in link/i }));
    expect(await screen.findByRole('heading', { name: /check your inbox/i })).toBeInTheDocument();
    expect(authService.sendSignInLink).toHaveBeenCalledWith('returning@example.org', undefined, '/quiz');
  });

  it('points unknown emails to registration', async () => {
    authService.sendSignInLink.mockRejectedValue(new AppError('We could not find an account for that email address.', 'otp_disabled'));
    renderAt('/sign-in', <SignInPage />);
    await userEvent.type(screen.getByLabelText(/email address/i), 'new@example.org');
    await userEvent.click(screen.getByRole('button', { name: /email me a sign-in link/i }));
    expect(await screen.findByRole('link', { name: /register now/i })).toBeInTheDocument();
  });
});

describe('email verification link', () => {
  it('does not use the token until the person presses Confirm (email scanners open links first)', async () => {
    authService.verifyEmailToken.mockResolvedValue(undefined);
    renderAt('/auth/confirm?token_hash=abc123&type=email&next=/quiz', <AuthConfirmPage />, '/auth/confirm');
    const button = await screen.findByRole('button', { name: /confirm and sign in/i });
    await new Promise((r) => setTimeout(r, 20));
    expect(authService.verifyEmailToken).not.toHaveBeenCalled();
    expect(screen.queryByText('Quiz page')).not.toBeInTheDocument();
    await userEvent.click(button);
    expect(await screen.findByText('Quiz page')).toBeInTheDocument();
    expect(authService.verifyEmailToken).toHaveBeenCalledWith('abc123');
    expect(authService.verifyEmailToken).toHaveBeenCalledTimes(1);
  });

  it('shows a signup wording for confirmation links', async () => {
    renderAt('/auth/confirm?token_hash=abc&type=signup', <AuthConfirmPage />, '/auth/confirm');
    expect(await screen.findByRole('heading', { name: /confirm your email address/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm and start/i })).toBeInTheDocument();
  });

  it('handles expired or reused links with a way to get a new one', async () => {
    authService.verifyEmailToken.mockRejectedValue(new AppError('expired', 'otp_expired'));
    renderAt('/auth/confirm?token_hash=old&type=email', <AuthConfirmPage />, '/auth/confirm');
    await userEvent.click(await screen.findByRole('button', { name: /confirm and sign in/i }));
    expect(await screen.findByRole('heading', { name: /link expired/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /send a new sign-in link/i })).toBeInTheDocument();
  });

  it('handles error codes Supabase adds to the URL', async () => {
    renderAt('/auth/confirm?error=access_denied&error_code=otp_expired', <AuthConfirmPage />, '/auth/confirm');
    expect(await screen.findByRole('heading', { name: /link expired/i })).toBeInTheDocument();
    expect(authService.verifyEmailToken).not.toHaveBeenCalled();
  });

  it('accepts links from the default Supabase templates (PKCE code)', async () => {
    sessionState.value = { user: { id: 'u1' } };
    renderAt('/auth/confirm?next=/dashboard&code=pkce-code', <AuthConfirmPage />, '/auth/confirm');
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument();
    expect(authService.verifyEmailToken).not.toHaveBeenCalled();
  });

  it('explains when a PKCE link is opened in a different browser', async () => {
    renderAt('/auth/confirm?next=/quiz&code=pkce-code', <AuthConfirmPage />, '/auth/confirm');
    expect(await screen.findByText(/same device and in the same browser/i)).toBeInTheDocument();
  });

  it('ignores off-site redirect targets', async () => {
    authService.verifyEmailToken.mockResolvedValue(undefined);
    renderAt('/auth/confirm?token_hash=abc&next=//evil.example', <AuthConfirmPage />, '/auth/confirm');
    await userEvent.click(await screen.findByRole('button', { name: /confirm and sign in/i }));
    expect(await screen.findByText('Quiz page')).toBeInTheDocument();
  });
});

describe('admin route guard', () => {
  it('denies the admin area to non-administrators', async () => {
    authState.value = { user: { id: 'u1' }, session: null, isAdmin: false, loading: false };
    renderAt('/admin', <RequireAdmin><p>Secret admin</p></RequireAdmin>);
    await waitFor(() => expect(screen.getByText(/administrator access required/i)).toBeInTheDocument());
    expect(screen.queryByText('Secret admin')).not.toBeInTheDocument();
  });
});

describe('check-email resend wait', () => {
  it('keeps "Resend link" locked for 3 minutes, counting down as m:ss', async () => {
    vi.useFakeTimers();
    try {
      const { CheckEmail, RESEND_COOLDOWN_SECONDS } = await import('../../src/components/auth/CheckEmail');
      const { act } = await import('@testing-library/react');
      expect(RESEND_COOLDOWN_SECONDS).toBe(180);
      render(<CheckEmail email="a@example.org" onResend={vi.fn()} onChangeEmail={vi.fn()} />);
      expect(screen.getByRole('button', { name: 'Resend link in 3:00' })).toBeDisabled();
      for (let i = 0; i < 61; i++) await act(async () => { vi.advanceTimersByTime(1000); });
      expect(screen.getByRole('button', { name: 'Resend link in 1:59' })).toBeDisabled();
      for (let i = 0; i < 119; i++) await act(async () => { vi.advanceTimersByTime(1000); });
      expect(screen.getByRole('button', { name: 'Resend link' })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });
});
