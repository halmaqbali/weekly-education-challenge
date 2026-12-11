import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { signOut } from '../../services/auth';
import { Logo } from './Logo';
import { SoharLogo } from './SoharLogo';
import { Icon } from '../ui/Icon';
import { ButtonLink, cx } from '../ui/primitives';
import { LanguageSwitch } from './LanguageSwitch';
import { useI18n } from '../../i18n';
import { env } from '../../lib/env';

// Sohar University style: bold navy links, gold bar under the active one.
const navClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'border-b-[3px] px-3 py-2 text-sm font-bold transition-colors md:py-6',
    isActive ? 'border-gold-500 text-navy-900' : 'border-transparent text-navy-800 hover:border-gold-400 hover:text-navy-600',
  );

export function Header() {
  const { user, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { t } = useI18n();

  async function handleSignOut() {
    await signOut();
    setOpen(false);
    navigate('/');
  }

  const links = (
    <>
      <NavLink to="/" end className={navClass} onClick={() => setOpen(false)}>{t('Home')}</NavLink>
      {user && <NavLink to="/quiz" className={navClass} onClick={() => setOpen(false)}>{t('This week')}</NavLink>}
      {user && <NavLink to="/dashboard" className={navClass} onClick={() => setOpen(false)}>{t('My dashboard')}</NavLink>}
      {isAdmin && <NavLink to="/admin" className={navClass} onClick={() => setOpen(false)}>{t('Admin')}</NavLink>}
    </>
  );

  return (
    <>
    <div className="hidden bg-navy-800 text-white md:block">
      <div className="mx-auto flex h-10 max-w-6xl items-center justify-between gap-4 px-4 text-xs sm:px-6">
        <p className="font-medium text-white/90">{t('Free · 5 questions · Every week')}</p>
        <div className="flex items-center gap-4">
          {env.contactEmail && (
            <a className="inline-flex items-center gap-1.5 text-white/90 hover:text-gold-400" href={`mailto:${env.contactEmail}`}>
              <Icon name="mail" className="h-3.5 w-3.5" />{env.contactEmail}
            </a>
          )}
          {!user && <Link to="/register" className="font-semibold text-gold-400 hover:text-gold-100">{t('Register')}</Link>}
          <LanguageSwitch tone="dark" />
        </div>
      </div>
    </div>
    <header className="sticky top-0 z-30 border-b border-navy-100 bg-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 md:h-[76px]">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <SoharLogo className="h-11 md:h-14" />
          <span className="h-9 w-px bg-navy-100 md:h-11" aria-hidden="true" />
          <Link to="/" className="shrink-0" aria-label={t('Weekly Education Knowledge Challenge home')}>
            <span className="sm:hidden"><Logo compact /></span>
            <span className="hidden sm:inline"><Logo /></span>
          </Link>
        </div>
        <nav className="hidden items-center gap-1 md:flex" aria-label={t('Main')}>{links}</nav>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <button onClick={handleSignOut} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900">
              <Icon name="logout" className="h-4 w-4 rtl:rotate-180" /> {t('Sign out')}
            </button>
          ) : (
            <>
              <ButtonLink to="/sign-in" variant="ghost" size="sm">{t('Sign in')}</ButtonLink>
              <ButtonLink to="/register" size="sm" variant="gold">{t('Register')}</ButtonLink>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 md:hidden">
        <LanguageSwitch className="px-2.5" />
        <button className="rounded-lg p-2 text-navy-800" aria-label={t('Open menu')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? 'x' : 'menu'} className="h-6 w-6" />
        </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-navy-100 bg-white px-4 pb-4 md:hidden">
          <nav className="flex flex-col gap-1 pt-3" aria-label={t('Mobile')}>{links}</nav>
          <div className="mt-3 flex gap-2">
            {user ? (
              <button onClick={handleSignOut} className="w-full rounded-md px-4 py-2.5 text-sm font-semibold text-navy-800 ring-1 ring-navy-100">{t('Sign out')}</button>
            ) : (
              <>
                <ButtonLink to="/sign-in" variant="secondary" className="flex-1" onClick={() => setOpen(false)}>{t('Sign in')}</ButtonLink>
                <ButtonLink to="/register" variant="gold" className="flex-1" onClick={() => setOpen(false)}>{t('Register')}</ButtonLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
    </>
  );
}
