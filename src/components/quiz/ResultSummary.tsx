import { motivationalMessage, percentage } from '../../lib/results';
import { formatDateTime } from '../../lib/time';
import { Badge, Card } from '../ui/primitives';
import { Icon } from '../ui/Icon';
import { useI18n } from '../../i18n';
import { achievementName } from '../../i18n/content';

export function ResultSummary({ name, quizTitle, score, maxScore = 5, submittedAt, newAchievements = [] }: {
  name: string;
  quizTitle: string;
  /** null while the results are not yet published. */
  score: number | null;
  maxScore?: number;
  submittedAt?: string | null;
  newAchievements?: Array<{ code: string; name: string }>;
}) {
  const pct = score === null ? 0 : percentage(score, maxScore);
  const { t } = useI18n();
  const r = 52;
  const circumference = 2 * Math.PI * r;
  return (
    <Card className="overflow-hidden text-center">
      <p className="text-sm font-semibold text-teal-600">{t('Challenge completed')}</p>
      <h1 className="mt-1 text-2xl font-bold text-navy-900">{t('Well done, {name}!', { name })}</h1>
      <p className="mt-1 text-slate-600">{quizTitle}</p>
      {score === null ? (
        <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-2 rounded-xl bg-surface p-5" data-testid="results-pending">
          <Icon name="clock" className="h-8 w-8 text-brand-700" />
          <p className="font-semibold text-navy-900">{t('Your answers have been received')}</p>
          <p className="text-sm text-slate-600">{t('Your score will appear here once the results are published.')}</p>
        </div>
      ) : (
      <div className="relative mx-auto mt-6 h-36 w-36">
        <svg viewBox="0 0 120 120" className="h-36 w-36 -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={r} fill="none" stroke="#eef5fb" strokeWidth="12" />
          <circle cx="60" cy="60" r={r} fill="none" stroke="url(#score-g)" strokeWidth="12" strokeLinecap="round"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - pct / 100)} className="transition-all duration-700" />
          <defs><linearGradient id="score-g"><stop offset="0" stopColor="#2f7de1" /><stop offset="1" stopColor="#14a998" /></linearGradient></defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span dir="ltr" className="font-display text-4xl font-extrabold text-navy-900" data-testid="score">{score}/{maxScore}</span>
          <span className="text-sm font-semibold text-slate-500">{pct}%</span>
        </div>
      </div>
      )}
      <div className="mt-4 flex justify-center"><Badge tone="green"><Icon name="check" className="h-3.5 w-3.5" /> {t('Submitted')}</Badge></div>
      {score !== null && <p className="mx-auto mt-4 max-w-md text-navy-800">{motivationalMessage(score)}</p>}
      {submittedAt && <p className="mt-2 text-xs text-slate-500">{t('Submitted {date}', { date: formatDateTime(submittedAt) })}</p>}
      {newAchievements.length > 0 && (
        <div className="mt-6 rounded-xl bg-teal-50 p-4">
          <p className="text-sm font-semibold text-teal-700">{newAchievements.length > 1 ? t('New badges unlocked!') : t('New badge unlocked!')}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">{newAchievements.map((a) => <Badge key={a.code} tone="teal">{achievementName(a.code, a.name)}</Badge>)}</div>
        </div>
      )}
    </Card>
  );
}
