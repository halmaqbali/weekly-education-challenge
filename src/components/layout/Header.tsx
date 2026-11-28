import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { signOut } from '../../services/auth';
import { Logo } from './Logo';
import { Icon } from '../ui/Icon';
import { ButtonLink, cx } from '../ui/primitives';

const navClass = ({ isActive }: { isActive: boolean }) =>
  cx('rounded-lg px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-navy-50 text-navy-900' : 'text-slate-600 hover:text-navy-900');

export function Header() {
  const { user, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    setOpen(false);
    navigate('/');
  }

  const links = (
    <>
      <NavLink to="/" end className={navClass} onClick={() => setOpen(false)}>Home</NavLink>
      {user && <NavLink to="/quiz" className={navClass} onClick={() => setOpen(false)}>This week</NavLink>}
      {user && <NavLink to="/dashboard" className={navClass} onClick={() => setOpen(false)}>My dashboard</NavLink>}
      {isAdmin && <NavLink to="/admin" className={navClass} onClick={() => setOpen(false)}>Admin</NavLink>}
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-navy-100/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="shrink-0" aria-label="Weekly Education Knowledge Challenge home"><Logo /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">{links}</nav>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <button onClick={handleSignOut} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900">
              <Icon name="logout" className="h-4 w-4" /> Sign out
            </button>
          ) : (
            <>
              <ButtonLink to="/sign-in" variant="ghost" size="sm">Sign in</ButtonLink>
              <ButtonLink to="/register" size="sm">Register</ButtonLink>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-navy-800 md:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? 'x' : 'menu'} className="h-6 w-6" />
        </button>
      </div>
      {open && (
        <div className="border-t border-navy-100 bg-white px-4 pb-4 md:hidden">
          <nav className="flex flex-col gap-1 pt-3" aria-label="Mobile">{links}</nav>
          <div className="mt-3 flex gap-2">
            {user ? (
              <button onClick={handleSignOut} className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-navy-800 ring-1 ring-navy-100">Sign out</button>
            ) : (
              <>
                <ButtonLink to="/sign-in" variant="secondary" className="flex-1" onClick={() => setOpen(false)}>Sign in</ButtonLink>
                <ButtonLink to="/register" className="flex-1" onClick={() => setOpen(false)}>Register</ButtonLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
