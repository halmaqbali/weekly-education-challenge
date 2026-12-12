import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../hooks/useAuth';
import { getQuizOverview } from '../services/quiz';
import { pickFeaturedQuiz, previousQuizzes, upcomingQuizzes } from '../lib/quizSelection';
import { clockSkewMs, formatDate, formatDateTime } from '../lib/time';
import { isConfigured } from '../lib/env';
import { Countdown } from '../components/quiz/Countdown';
import { Icon } from '../components/ui/Icon';
import { Alert, Badge, ButtonLink, Card, Spinner } from '../components/ui/primitives';
import type { QuizSummary } from '../types/domain';
import { useI18n } from '../i18n';

const OBJECTIVES = [
  { icon: 'globe', title: 'Understand UNESCO', text: "Learn how UNESCO works for peace through education, science and culture." },
  { icon: 'book', title: 'Champion SDG 4', text: 'Explore the global goal for inclusive, equitable, quality education for all.' },
  { icon: 'lightbulb', title: 'Think digitally', text: 'Build awareness of digital literacy, AI in education and open resources.' },
  { icon: 'users', title: 'Learn for peace', text: 'Discover global citizenship, sustainability and respect for diversity.' },
];

function FeaturedQuiz({ quiz, skew }: { quiz: QuizSummary; skew: number }) {
  const { user } = useAuth();
  const done = quiz.my_attempt_status === 'submitted';
  const { t, pick } = useI18n();
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute -end-10 -top-10 h-40 w-40 rounded-full bg-teal-100/60 blur-2xl" aria-hidden="true" />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="blue">{t('Week {n}', { n: quiz.week_number })}</Badge>
          {quiz.phase === 'open' && <Badge tone="teal">{t('Open now')}</Badge>}
          {quiz.phase === 'upcoming' && <Badge tone="amber">{t('Opens soon')}</Badge>}
          {quiz.phase === 'closed' && <Badge tone="gray">{t('Closed')}</Badge>}
        </div>
        <p className="mt-4 text-sm font-medium text-slate-500">{t("This week's topic")}</p>
        <h2 className="mt-1 text-2xl font-bold text-navy-900">{pick(quiz.topic, quiz.topic_ar)}</h2>
        {quiz.description && <p className="mt-2 text-slate-600">{pick(quiz.description, quiz.description_ar)}</p>}
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">{t('Questions')}</dt>
            <dd className="text-lg font-bold text-navy-900">5</dd>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <dt className="text-slate-500">{t('Points available')}</dt>
            <dd className="text-lg font-bold text-navy-900">5</dd>
          </div>
        </dl>
        <div className="mt-5">
          {quiz.phase === 'open' && <Countdown target={quiz.closes_at} skewMs={skew} label={t('Quiz closes in')} />}
          {quiz.phase === 'upcoming' && <Countdown target={quiz.opens_at} skewMs={skew} label={t('Quiz opens in')} />}
          {quiz.phase === 'closed' && <p className="text-sm text-slate-600">{t('Closed on {date}. The next challenge will be announced soon.', { date: formatDateTime(quiz.closes_at) })}</p>}
        </div>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {quiz.phase === 'open' && !done && (
            <ButtonLink to={user ? '/quiz' : '/register'} size="lg" variant="teal" className="w-full sm:w-auto">
              {t('Start Challenge')} <Icon name="arrowRight" className="h-5 w-5 rtl:rotate-180" />
            </ButtonLink>
          )}
          {done && <ButtonLink to="/quiz" size="lg" variant="secondary">{t('View my result')}</ButtonLink>}
          {!user && <ButtonLink to="/sign-in" size="lg" variant="secondary">{t('Returning participant? Sign in')}</ButtonLink>}
        </div>
        {quiz.phase === 'open' && <p className="mt-3 text-xs text-slate-500">{t('Closes {date}', { date: formatDateTime(quiz.closes_at) })}</p>}
      </div>
    </Card>
  );
}

export function HomePage() {
  const { data, loading, error } = useAsync(getQuizOverview, [], isConfigured);
  const skew = useMemo(() => (data ? clockSkewMs(data.server_time) : 0), [data]);
  const quizzes = data?.quizzes ?? [];
  const featured = pickFeaturedQuiz(quizzes);
  const previous = previousQuizzes(quizzes);
  const upcoming = upcomingQuizzes(quizzes, featured?.id);
  const { t, pick } = useI18n();
  const objectives = OBJECTIVES.map((o) => ({ ...o, title: t(o.title), text: t(o.text) }));

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-brand-700 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-30" aria-hidden="true">
          <div className="absolute -start-24 top-10 h-72 w-72 animate-float rounded-full bg-gold-400/30 blur-3xl" />
          <div className="absolute bottom-0 end-0 h-80 w-80 rounded-full bg-brand-500/40 blur-3xl" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.1fr_1fr] md:py-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-gold-400 ring-1 ring-white/25">{t('Free · 5 questions · Every week')}</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">{t('Weekly Education Knowledge Challenge')}</h1>
            <p className="mt-4 max-w-xl text-lg text-navy-100">
              {t("Test and grow your knowledge of education, UNESCO's work and sustainable development. Answer five questions each week, see your score when results are published, and learn from clear explanations backed by official sources.")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/register" size="lg" variant="gold">{t('Join the challenge')}</ButtonLink>
              <ButtonLink to="/sign-in" size="lg" variant="secondary" className="bg-white/10 text-white ring-white/30 hover:bg-white/20">{t('Sign in')}</ButtonLink>
            </div>
          </div>
          <div className="animate-fade-up text-ink [animation-delay:120ms]">
            {loading && <Card className="flex justify-center py-16"><Spinner /></Card>}
            {error && <Alert tone="red" title={t("Could not load this week's quiz")}>{error.message}</Alert>}
            {!loading && !error && featured && <FeaturedQuiz quiz={featured} skew={skew} />}
            {!loading && !error && !featured && (
              <Card><p className="font-semibold text-navy-900">{t('The first challenge is coming soon.')}</p><p className="mt-1 text-slate-600">{t("Register now and we'll be ready when it opens.")}</p></Card>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold text-navy-900 sm:text-3xl">{t('Educational objectives')}</h2>
        <p className="mt-2 max-w-2xl text-slate-600">{t('Each week focuses on one theme connected to education and the 2030 Agenda for Sustainable Development.')}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {objectives.map((o) => (
            <Card key={o.title} className="transition-transform duration-200 hover:-translate-y-1">
              <div className="inline-flex rounded-xl bg-gradient-to-br from-brand-50 to-teal-50 p-2.5 text-teal-600"><Icon name={o.icon} /></div>
              <h3 className="mt-4 font-semibold text-navy-900">{o.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{o.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-navy-900 sm:text-3xl">{t('How it works')}</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-4">
            {[
              ['Register', 'Enter your name and email. No password needed.'],
              ['Verify', 'Click the secure link we email you.'],
              ['Answer', 'Five multiple-choice questions. Save and resume any time before closing.'],
              ['Learn', 'See your score and full explanations once the results are published.'],
            ].map(([title, text]) => [t(title!), t(text!)]).map(([title, text], i) => (
              <li key={title} className="relative ps-12">
                <span className="absolute start-0 top-0 flex h-9 w-9 items-center justify-center rounded-full bg-teal-500 font-bold text-white">{i + 1}</span>
                <p className="font-semibold text-navy-900">{title}</p>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold text-navy-900">{t('Previous quiz topics')}</h2>
          {previous.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">{t('Past topics will appear here after each week closes.')}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {previous.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-navy-100">
                  <span><span className="me-2 text-sm font-semibold text-teal-600">{t('Week {n}', { n: q.week_number })}</span><span className="text-navy-900">{pick(q.topic, q.topic_ar)}</span></span>
                  <span className="shrink-0 text-xs text-slate-500">{formatDate(q.closes_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="text-xl font-bold text-navy-900">{t('Coming up')}</h2>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">{t('New topics are announced every week.')}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {upcoming.map((q) => (
                <li key={q.id} className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-navy-100">
                  <span><span className="me-2 text-sm font-semibold text-brand-600">{t('Week {n}', { n: q.week_number })}</span><span className="text-navy-900">{pick(q.topic, q.topic_ar)}</span></span>
                  <span className="shrink-0 text-xs text-slate-500">{t('Opens {date}', { date: formatDate(q.opens_at) })}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-6 text-sm text-slate-600">
            {t('Already registered?')} <Link to="/sign-in" className="font-semibold text-brand-700 underline">{t('Sign in with a magic link')}</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
