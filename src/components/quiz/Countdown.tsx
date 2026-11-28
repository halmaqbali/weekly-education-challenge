import { useCountdown } from '../../hooks/useCountdown';
import { useI18n } from '../../i18n';

export function Countdown({ target, skewMs = 0, label }: { target: string; skewMs?: number; label: string }) {
  const parts = useCountdown(target, skewMs);
  const { t } = useI18n();
  if (!parts) return null;
  const units: Array<[number, string]> = [
    [parts.days, t('days')],
    [parts.hours, t('hours')],
    [parts.minutes, t('min')],
    [parts.seconds, t('sec')],
  ];
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <div dir="ltr" className="mt-2 grid grid-cols-4 gap-2" role="timer" aria-live="off"
        aria-label={t('{d} days {h} hours {m} minutes remaining', { d: parts.days, h: parts.hours, m: parts.minutes })}>
        {units.map(([value, unit]) => (
          <div key={unit} className="rounded-xl bg-navy-50 px-2 py-2 text-center">
            <span className="block font-display text-xl font-bold tabular-nums text-navy-900 sm:text-2xl">{String(value).padStart(2, '0')}</span>
            <span className="text-[11px] uppercase tracking-wide text-slate-500">{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
