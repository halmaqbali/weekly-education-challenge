import { Link } from 'react-router-dom';
import { env } from '../../lib/env';
import { Logo } from './Logo';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-navy-100 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-slate-600">A free weekly learning challenge about education, UNESCO's work and sustainable development.</p>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-navy-900">Participate</p>
          <ul className="mt-2 space-y-1.5 text-slate-600">
            <li><Link className="hover:text-navy-900" to="/register">Register</Link></li>
            <li><Link className="hover:text-navy-900" to="/sign-in">Sign in</Link></li>
            <li><Link className="hover:text-navy-900" to="/privacy">Privacy policy</Link></li>
          </ul>
        </div>
        <div className="text-sm text-slate-600">
          <p className="font-semibold text-navy-900">About</p>
          <p className="mt-2">
            This is an independent educational initiative organised by {env.organiserName}. It is not affiliated with,
            endorsed by or operated by UNESCO or the United Nations. Questions cite official UNESCO and UN sources.
          </p>
          {env.contactEmail && <p className="mt-2">Contact: <a className="text-brand-700 underline" href={`mailto:${env.contactEmail}`}>{env.contactEmail}</a></p>}
        </div>
      </div>
      <p className="border-t border-navy-100 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} Weekly Education Knowledge Challenge</p>
    </footer>
  );
}
