import { useI18n } from '../../i18n';
import { cx } from '../ui/primitives';

/** Switches between English and Arabic. Shows the other language's name. */
export function LanguageSwitch({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const { lang, setLang } = useI18n();
  const other = lang === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      onClick={() => setLang(other)}
      lang={other}
      className={cx(
        tone === 'dark'
          ? 'inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white hover:text-gold-400'
          : 'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold text-navy-700 ring-1 ring-navy-100 hover:bg-navy-50',
        className,
      )}
      aria-label={other === 'ar' ? 'التبديل إلى العربية' : 'Switch to English'}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
      </svg>
      {other === 'ar' ? 'العربية' : 'English'}
    </button>
  );
}
