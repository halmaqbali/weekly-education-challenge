import { useI18n } from '../../i18n';

/** Original wordmark for the challenge. Deliberately not based on any UNESCO emblem. */
export function Logo({ compact = false, tone = 'light' }: { compact?: boolean; tone?: 'light' | 'dark' }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="wekc-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#015f9e" />
            <stop offset="1" stopColor="#004c6d" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="11" fill="url(#wekc-g)" />
        <path d="M9 14c4-2 8-2 11 1 3-3 7-3 11-1v14c-4-2-8-2-11 1-3-3-7-3-11-1V14z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        <path d="M20 15v14" stroke="#fff" strokeWidth="2" />
        <circle cx="30" cy="10" r="3" fill="#d7c826" />
      </svg>
      {!compact && (
        <span className="leading-tight">
          <span className={`block font-display text-base font-bold ${tone === 'dark' ? 'text-white' : 'text-navy-800'}`}>{t('Weekly Education')}</span>
          <span className={`block text-xs font-semibold tracking-wide ${tone === 'dark' ? 'text-gold-400' : 'text-teal-600'}`}>{t('Knowledge Challenge')}</span>
        </span>
      )}
    </span>
  );
}
