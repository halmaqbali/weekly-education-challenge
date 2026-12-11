import { Link } from 'react-router-dom';
import { env } from '../../lib/env';
import { Logo } from './Logo';
import { SoharLogo } from './SoharLogo';
import { useI18n } from '../../i18n';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-20 border-t-4 border-gold-500 bg-navy-600 text-white/85">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-4">
            <SoharLogo tone="dark" className="h-14" />
            <span className="h-10 w-px bg-white/30" aria-hidden="true" />
            <Logo tone="dark" />
          </div>
          <p className="mt-4 text-sm">{t("A free weekly learning challenge about education, UNESCO's work and sustainable development.")}</p>
        </div>
        <div className="text-sm">
          <p className="text-lg font-semibold text-white">{t('Participate')}</p>
          <ul className="mt-2 space-y-1.5">
            <li><Link className="hover:text-gold-400" to="/register">{t('Register')}</Link></li>
            <li><Link className="hover:text-gold-400" to="/sign-in">{t('Sign in')}</Link></li>
            <li><Link className="hover:text-gold-400" to="/privacy">{t('Privacy policy')}</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="text-lg font-semibold text-white">{t('About')}</p>
          <p className="mt-2">
            {t('This is an independent educational initiative organised by {organiser}. It is not affiliated with, endorsed by or operated by UNESCO or the United Nations. Questions cite official UNESCO and UN sources.', { organiser: env.organiserName })}
          </p>
          {env.contactEmail && <p className="mt-2">{t('Contact:')} <a className="text-gold-400 underline" href={`mailto:${env.contactEmail}`}>{env.contactEmail}</a></p>}
        </div>
      </div>
      <p className="bg-navy-800 py-4 text-center text-xs text-white/75">© {new Date().getFullYear()} {t('Weekly Education Knowledge Challenge')}</p>
    </footer>
  );
}
