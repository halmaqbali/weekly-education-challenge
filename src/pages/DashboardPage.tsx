import { Link } from 'react-router-dom';
import { useAsync } from '../hooks/useAsync';
import { getDashboard } from '../services/participant';
import { getQuizOverview } from '../services/quiz';
import { pickFeaturedQuiz } from '../lib/quizSelection';
import { formatDate, formatDateTime } from '../lib/time';
import { Container } from '../components/layout/Layout';
import { Alert, Badge, ButtonLink, Card, LoadingBlock, PageHeader, StatCard, cx } from '../components/ui/primitives';
import { Icon } from '../components/ui/Icon';
import { BarChart } from '../components/charts/BarChart';
import { useI18n } from '../i18n';
import { achievementDescription, achievementName } from '../i18n/content';

export function DashboardPage() {
  const dash = useAsync(getDashboard);
  const overview = useAsync(getQuizOverview);
  const { t, pick } = useI18n();

  if (dash.loading) return <LoadingBlock label={t('Loading your dashboard…')} />;
  if (dash.error || !dash.data) return <Container><Alert tone="red" title={t('Could not load your dashboard')}>{dash.error?.message}</Alert></Container>;

  const { profile, stats, history, achievements } = dash.data;
  const current = overview.data ? pickFeaturedQuiz(overview.data.quizzes) : undefined;
  const chartData = [...history].filter((h) => h.status === 'submitted' && h.score !== null).sort((a, b) => a.week_number - b.week_number)
    .map((h) => ({ label: t('W{n}', { n: h.week_number }), value: h.score ?? 0 }));
  const earned = achievements.filter((a) => a.earned_at).length;

  return (
    <Container>
      <PageHeader title={t('Hello, {name}', { name: profile.full_name })} subtitle={t('Your learning journey at a glance.')}
        actions={<ButtonLink to="/account" variant="secondary" size="sm"><Icon name="settings" className="h-4 w-4" /> {t('Account settings')}</ButtonLink>} />

      {current && (
        <Card className="mb-6 flex flex-col gap-4 bg-gradient-to-r rtl:bg-gradient-to-l from-navy-800 to-brand-700 text-white ring-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-navy-100">{t('Current challenge · Week {n}', { n: current.week_number })}</p>
            <p className="mt-1 text-xl font-bold">{pick(current.topic, current.topic_ar)}</p>
            <p className="mt-1 text-sm text-navy-100">
              {current.phase === 'open' && t('Closes {date}', { date: formatDateTime(current.closes_at) })}
              {current.phase === 'upcoming' && t('Opens {date}', { date: formatDateTime(current.opens_at) })}
              {current.phase === 'closed' && t('Closed {date}', { date: formatDateTime(current.closes_at) })}
            </p>
          </div>
          {current.phase === 'open' && (
            <ButtonLink to="/quiz" variant="teal" size="lg">
              {current.my_attempt_status === 'submitted' ? t('View result') : current.my_attempt_status === 'in_progress' ? t('Resume challenge') : t('Start challenge')}
            </ButtonLink>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label={t('Total points')} value={stats.total_points} icon="star" />
        <StatCard label={t('Average score')} value={`${stats.average_score}/5`} icon="chart" />
        <StatCard label={t('Weeks participated')} value={stats.weeks_participated} icon="calendar" />
        <StatCard label={t('Current streak')} value={t('{n} wk', { n: stats.current_streak })} icon="flame" hint={t('Best: {n}', { n: stats.best_streak })} />
        <StatCard label={t('Badges')} value={`${earned}/${achievements.length}`} icon="trophy" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h2 className="font-semibold text-navy-900">{t('Learning progress')}</h2>
          <p className="text-sm text-slate-500">{t('Score per week (out of 5)')}</p>
          <div className="mt-4"><BarChart data={chartData} max={5} valueLabel={t('Score')} ariaLabel={t('Bar chart of your weekly scores')} /></div>
        </Card>
        <Card>
          <h2 className="font-semibold text-navy-900">{t('Achievement badges')}</h2>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {achievements.map((a) => (
              <li key={a.code} className={cx('rounded-xl p-3 ring-1', a.earned_at ? 'bg-teal-50 ring-teal-100' : 'bg-surface ring-navy-100 opacity-70')}>
                <div className={cx('inline-flex rounded-lg p-1.5', a.earned_at ? 'bg-teal-500 text-white' : 'bg-white text-slate-400')}><Icon name={a.icon} className="h-4 w-4" /></div>
                <p className="mt-2 text-sm font-semibold text-navy-900">{achievementName(a.code, a.name)}</p>
                <p className="text-xs text-slate-600">{achievementDescription(a.code, a.description)}</p>
                {a.earned_at && <p className="mt-1 text-[11px] text-teal-700">{t('Earned {date}', { date: formatDate(a.earned_at) })}</p>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="font-semibold text-navy-900">{t('Completed quizzes')}</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">{t("You haven't taken part yet.")} <Link to="/quiz" className="font-semibold text-brand-700 underline">{t("Start this week's challenge")}</Link>.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-start text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="py-2 pe-3">{t('Week')}</th><th className="py-2 pe-3">{t('Topic')}</th><th className="py-2 pe-3">{t('Score')}</th><th className="py-2 pe-3">{t('Submitted')}</th><th className="py-2">{t('Review')}</th></tr>
              </thead>
              <tbody className="divide-y divide-navy-50">
                {history.map((h) => (
                  <tr key={h.quiz_id}>
                    <td className="py-3 pe-3 font-semibold text-navy-900">{h.week_number}</td>
                    <td className="py-3 pe-3">{pick(h.topic, h.topic_ar)}</td>
                    <td className="py-3 pe-3">{h.status === 'submitted' && h.score === null ? <Badge tone="gray">{t('Results pending')}</Badge> : h.status === 'submitted' ? <Badge tone={h.score === 5 ? 'teal' : 'blue'}><span dir="ltr">{h.score}/{h.max_score}</span></Badge> : <Badge tone="amber">{t('In progress')}</Badge>}</td>
                    <td className="py-3 pe-3 text-slate-600">{h.submitted_at ? formatDate(h.submitted_at) : '—'}</td>
                    <td className="py-3">
                      {h.review_available ? <Link to={`/quiz/${h.quiz_id}`} className="inline-block py-2 font-semibold text-brand-700 underline">{t('Review answers')}</Link>
                        : h.status === 'in_progress' && h.phase === 'open' ? <Link to="/quiz" className="inline-block py-2 font-semibold text-brand-700 underline">{t('Resume')}</Link>
                        : <span className="text-xs text-slate-500">{h.phase === 'closed' && h.status === 'submitted' ? t('After results are published') : t('After closing')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Container>
  );
}
