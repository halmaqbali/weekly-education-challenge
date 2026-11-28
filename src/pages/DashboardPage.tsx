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

export function DashboardPage() {
  const dash = useAsync(getDashboard);
  const overview = useAsync(getQuizOverview);

  if (dash.loading) return <LoadingBlock label="Loading your dashboard…" />;
  if (dash.error || !dash.data) return <Container><Alert tone="red" title="Could not load your dashboard">{dash.error?.message}</Alert></Container>;

  const { profile, stats, history, achievements } = dash.data;
  const current = overview.data ? pickFeaturedQuiz(overview.data.quizzes) : undefined;
  const chartData = [...history].filter((h) => h.status === 'submitted').sort((a, b) => a.week_number - b.week_number)
    .map((h) => ({ label: `W${h.week_number}`, value: h.score ?? 0 }));
  const earned = achievements.filter((a) => a.earned_at).length;

  return (
    <Container>
      <PageHeader title={`Hello, ${profile.full_name}`} subtitle="Your learning journey at a glance."
        actions={<ButtonLink to="/account" variant="secondary" size="sm"><Icon name="settings" className="h-4 w-4" /> Account settings</ButtonLink>} />

      {current && (
        <Card className="mb-6 flex flex-col gap-4 bg-gradient-to-r from-navy-800 to-brand-700 text-white ring-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-navy-100">Current challenge · Week {current.week_number}</p>
            <p className="mt-1 text-xl font-bold">{current.topic}</p>
            <p className="mt-1 text-sm text-navy-100">
              {current.phase === 'open' && `Closes ${formatDateTime(current.closes_at)}`}
              {current.phase === 'upcoming' && `Opens ${formatDateTime(current.opens_at)}`}
              {current.phase === 'closed' && `Closed ${formatDateTime(current.closes_at)}`}
            </p>
          </div>
          {current.phase === 'open' && (
            <ButtonLink to="/quiz" variant="teal" size="lg">
              {current.my_attempt_status === 'submitted' ? 'View result' : current.my_attempt_status === 'in_progress' ? 'Resume challenge' : 'Start challenge'}
            </ButtonLink>
          )}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Total points" value={stats.total_points} icon="star" />
        <StatCard label="Average score" value={`${stats.average_score}/5`} icon="chart" />
        <StatCard label="Weeks participated" value={stats.weeks_participated} icon="calendar" />
        <StatCard label="Current streak" value={`${stats.current_streak} wk`} icon="flame" hint={`Best: ${stats.best_streak}`} />
        <StatCard label="Badges" value={`${earned}/${achievements.length}`} icon="trophy" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h2 className="font-semibold text-navy-900">Learning progress</h2>
          <p className="text-sm text-slate-500">Score per week (out of 5)</p>
          <div className="mt-4"><BarChart data={chartData} max={5} valueLabel="Score" ariaLabel="Bar chart of your weekly scores" /></div>
        </Card>
        <Card>
          <h2 className="font-semibold text-navy-900">Achievement badges</h2>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {achievements.map((a) => (
              <li key={a.code} className={cx('rounded-xl p-3 ring-1', a.earned_at ? 'bg-teal-50 ring-teal-100' : 'bg-surface ring-navy-100 opacity-70')}>
                <div className={cx('inline-flex rounded-lg p-1.5', a.earned_at ? 'bg-teal-500 text-white' : 'bg-white text-slate-400')}><Icon name={a.icon} className="h-4 w-4" /></div>
                <p className="mt-2 text-sm font-semibold text-navy-900">{a.name}</p>
                <p className="text-xs text-slate-600">{a.description}</p>
                {a.earned_at && <p className="mt-1 text-[11px] text-teal-700">Earned {formatDate(a.earned_at)}</p>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="font-semibold text-navy-900">Completed quizzes</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">You haven't taken part yet. <Link to="/quiz" className="font-semibold text-brand-700 underline">Start this week's challenge</Link>.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="py-2 pr-3">Week</th><th className="py-2 pr-3">Topic</th><th className="py-2 pr-3">Score</th><th className="py-2 pr-3">Submitted</th><th className="py-2">Review</th></tr>
              </thead>
              <tbody className="divide-y divide-navy-50">
                {history.map((h) => (
                  <tr key={h.quiz_id}>
                    <td className="py-3 pr-3 font-semibold text-navy-900">{h.week_number}</td>
                    <td className="py-3 pr-3">{h.topic}</td>
                    <td className="py-3 pr-3">{h.status === 'submitted' ? <Badge tone={h.score === 5 ? 'teal' : 'blue'}>{h.score}/{h.max_score}</Badge> : <Badge tone="amber">In progress</Badge>}</td>
                    <td className="py-3 pr-3 text-slate-600">{h.submitted_at ? formatDate(h.submitted_at) : '—'}</td>
                    <td className="py-3">
                      {h.review_available ? <Link to={`/quiz/${h.quiz_id}`} className="inline-block py-2 font-semibold text-brand-700 underline">Review answers</Link>
                        : h.status === 'in_progress' && h.phase === 'open' ? <Link to="/quiz" className="inline-block py-2 font-semibold text-brand-700 underline">Resume</Link>
                        : <span className="text-xs text-slate-500">After closing</span>}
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
