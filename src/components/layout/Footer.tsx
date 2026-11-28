import { Link } from 'react-router-dom';
import { env } from '../../lib/env';
import { Logo } from './Logo';
import { useI18n } from '../../i18n';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-20 border-t border-navy-100 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-slate-600">{t("A free weekly learning challenge about education, UNESCO's work and sustainable development.")}</p>
        </div>
        <div className="text-sm">
          <p className="font-semibold text-navy-900">{t('Participate')}</p>
          <ul className="mt-2 space-y-1.5 text-slate-600">
            <li><Link className="hover:text-navy-900" to="/register">{t('Register')}</Link></li>
            <li><Link className="hover:text-navy-900" to="/sign-in">{t('Sign in')}</Link></li>
            <li><Link className="hover:text-navy-900" to="/privacy">{t('Privacy policy')}</Link></li>
          </ul>
        </div>
        <div className="text-sm text-slate-600">
          <p className="font-semibold text-navy-900">{t('About')}</p>
          <p className="mt-2">
            {t('This is an independent educational initiative organised by {organiser}. It is not affiliated with, endorsed by or operated by UNESCO or the United Nations. Questions cite official UNESCO and UN sources.', { organiser: env.organiserName })}
          </p>
          {env.contactEmail && <p className="mt-2">{t('Contact:')} <a className="text-brand-700 underline" href={`mailto:${env.contactEmail}`}>{env.contactEmail}</a></p>}
        </div>
      </div>
      <p className="border-t border-navy-100 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} {t('Weekly Education Knowledge Challenge')}</p>
    </footer>
  );
}
