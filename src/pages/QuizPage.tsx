import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getAttempt, getQuizOverview, saveAnswer, startAttempt, submitAttempt } from '../services/quiz';
import { updateProfile } from '../services/participant';
import { pickFeaturedQuiz } from '../lib/quizSelection';
import { clockSkewMs, formatDateTime } from '../lib/time';
import { toAppError } from '../lib/errors';
import type { AttemptPayload, SubmissionResult } from '../types/domain';
import { Container } from '../components/layout/Layout';
import { Alert, Button, ButtonLink, Card, EmptyState, LoadingBlock, ProgressBar, cx } from '../components/ui/primitives';
import { Icon } from '../components/ui/Icon';
import { QuestionCard } from '../components/quiz/QuestionCard';
import { ResultSummary } from '../components/quiz/ResultSummary';
import { QuizReview } from '../components/quiz/QuizReview';
import { Countdown } from '../components/quiz/Countdown';
import { useI18n } from '../i18n';

type View = 'question' | 'review';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export function QuizPage() {
  const { quizId: routeQuizId } = useParams();
  const [quizId, setQuizId] = useState<string | null | undefined>(routeQuizId);
  const [payload, setPayload] = useState<AttemptPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>('question');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [privacyNeeded, setPrivacyNeeded] = useState(false);
  const { t, pick } = useI18n();

  const applyPayload = useCallback((p: AttemptPayload) => {
    setPayload(p);
    const saved: Record<string, string> = {};
    for (const q of p.questions) if (q.selected_option_id) saved[q.quiz_question_id] = q.selected_option_id;
    setAnswers(saved);
    // Resume at the first unanswered question.
    const firstOpen = p.questions.findIndex((q) => !q.selected_option_id);
    setIndex(firstOpen === -1 ? Math.max(0, p.questions.length - 1) : firstOpen);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let id = routeQuizId;
      if (!id) {
        const overview = await getQuizOverview();
        id = pickFeaturedQuiz(overview.quizzes)?.id;
      }
      setQuizId(id ?? null);
      if (id) applyPayload(await getAttempt(id));
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setLoading(false);
    }
  }, [routeQuizId, applyPayload]);

  useEffect(() => { void load(); }, [load]);

  const skew = useMemo(() => (payload ? clockSkewMs(payload.server_time) : 0), [payload]);
  const questions = payload?.questions ?? [];
  const answeredCount = questions.filter((q) => answers[q.quiz_question_id]).length;
  const current = questions[index];

  async function begin(acceptPrivacy = false) {
    if (!quizId) return;
    setBusy(true);
    setActionError(null);
    try {
      if (acceptPrivacy) await updateProfile({ acceptPrivacy: true });
      applyPayload(await startAttempt(quizId));
      setPrivacyNeeded(false);
      setView('question');
    } catch (err) {
      const e = toAppError(err);
      setPrivacyNeeded(/privacy policy|سياسة الخصوصية/i.test(e.message));
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function select(optionId: string) {
    if (!current || !payload?.attempt) return;
    const qid = current.quiz_question_id;
    setAnswers((a) => ({ ...a, [qid]: optionId }));
    setSaveState('saving');
    try {
      await saveAnswer(payload.attempt.id, qid, optionId);
      setSaveState('saved');
    } catch (err) {
      // The answer is kept locally and sent again on submission.
      setSaveState('error');
      setActionError(toAppError(err).message);
    }
  }

  async function submit() {
    if (!payload?.attempt) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await submitAttempt(payload.attempt.id, answers);
      setResult(res);
      setConfirming(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setActionError(toAppError(err).message);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingBlock label={t('Loading your challenge…')} />;
  if (error) return <Container className="max-w-3xl"><Alert tone="red" title={t('Something went wrong')}>{error}</Alert></Container>;
  if (!quizId || !payload) {
    return (
      <Container className="max-w-3xl">
        <EmptyState icon="calendar" title={t('No challenge is available right now')}>{t('The next weekly challenge will appear here when it opens.')}</EmptyState>
      </Container>
    );
  }

  const { quiz, attempt, participant_name: name } = payload;

  // ---- Just submitted -------------------------------------------------------
  if (result) {
    return (
      <Container className="max-w-3xl space-y-6">
        <ResultSummary name={result.participant_name} quizTitle={pick(result.quiz_title, result.quiz_title_ar)} score={result.score}
          maxScore={result.max_score} newAchievements={result.new_achievements} />
        <Alert tone="blue" title={t('Correct answers and explanations')}>
          {result.score === null
            ? t('Your score, the correct answers and explanations will be shared when the results are published.')
            : t('To keep the challenge fair, answers are revealed after the quiz closes on {date}.', { date: formatDateTime(quiz.closes_at) })}
        </Alert>
        <div className="flex flex-wrap justify-center gap-3">
          <ButtonLink to="/dashboard">{t('Go to my dashboard')}</ButtonLink>
          <ButtonLink to="/" variant="secondary">{t('Back to home')}</ButtonLink>
        </div>
      </Container>
    );
  }

  // ---- Already submitted ----------------------------------------------------
  if (attempt?.status === 'submitted') {
    return (
      <Container className="max-w-3xl space-y-6">
        <ResultSummary name={name} quizTitle={pick(quiz.title, quiz.title_ar)} score={attempt.score ?? null} maxScore={attempt.max_score} submittedAt={attempt.submitted_at} />
        {payload.review_available ? (
          <>
            <h2 className="text-xl font-bold text-navy-900">{t('Review your answers')}</h2>
            <QuizReview questions={questions} />
          </>
        ) : quiz.phase === 'closed' && !payload.results_published ? (
          <Alert tone="blue" title={t('Results not published yet')}>
            {t('The quiz has closed. Your score, the correct answers and explanations will appear here once the results are published.')}
          </Alert>
        ) : (
          <Alert tone="blue" title={t('Review opens after the quiz closes')}>
            {t("You'll be able to see the correct answers, explanations and official references after {date}.", { date: formatDateTime(quiz.closes_at) })}
          </Alert>
        )}
        <div className="flex justify-center"><ButtonLink to="/dashboard" variant="secondary">{t('My dashboard')}</ButtonLink></div>
      </Container>
    );
  }

  // ---- Not started ----------------------------------------------------------
  if (!attempt) {
    const needsPrivacy = privacyNeeded;
    return (
      <Container className="max-w-3xl">
        <Card>
          <p className="text-sm font-semibold text-teal-600">{t('Week {n}', { n: quiz.week_number })} · {pick(quiz.topic, quiz.topic_ar)}</p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900 sm:text-3xl">{pick(quiz.title, quiz.title_ar)}</h1>
          <p className="mt-2 text-slate-600">{t('Hello {name}!', { name })} {pick(quiz.description, quiz.description_ar)}</p>
          {quiz.phase === 'open' && (
            <>
              <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
                {[['list', t('5 multiple-choice questions')], ['clock', t('Progress saves automatically')], ['shield', t('One final submission')]].map(([icon, text]) => (
                  <li key={text} className="flex items-center gap-2 rounded-xl bg-surface p-3 text-navy-800"><Icon name={icon!} className="h-5 w-5 text-teal-600" />{text}</li>
                ))}
              </ul>
              <div className="mt-6"><Countdown target={quiz.closes_at} skewMs={skew} label={t('Time left to take part')} /></div>
              {actionError && !needsPrivacy && <div className="mt-4"><Alert tone="red">{actionError}</Alert></div>}
              {needsPrivacy ? (
                <div className="mt-6 space-y-3">
                  <Alert tone="amber">{t('Please accept the')} <Link to="/privacy" className="underline" target="_blank">{t('privacy policy')}</Link> {t('to take part.')}</Alert>
                  <Button size="lg" onClick={() => begin(true)} loading={busy}>{t('Accept and start')}</Button>
                </div>
              ) : (
                <Button size="lg" variant="teal" className="mt-6 w-full sm:w-auto" onClick={() => begin()} loading={busy}>
                  {t('Start Challenge')} <Icon name="arrowRight" className="rtl:rotate-180" />
                </Button>
              )}
            </>
          )}
          {quiz.phase === 'upcoming' && <div className="mt-6"><Countdown target={quiz.opens_at} skewMs={skew} label={t('Opens in')} /></div>}
          {quiz.phase === 'closed' && <div className="mt-6"><Alert tone="amber">{t("This quiz closed on {date}. Join next week's challenge!", { date: formatDateTime(quiz.closes_at) })}</Alert></div>}
        </Card>
      </Container>
    );
  }

  // ---- In progress ----------------------------------------------------------
  const unanswered = questions.length - answeredCount;
  return (
    <Container className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-slate-500">{t('Participant:')} <span className="font-semibold text-navy-900">{name}</span></p>
          <h1 className="text-lg font-bold text-navy-900 sm:text-xl">{pick(quiz.title, quiz.title_ar)}</h1>
        </div>
        <div className="text-end text-xs text-slate-500" aria-live="polite">
          {saveState === 'saving' && t('Saving…')}
          {saveState === 'saved' && <span className="text-teal-700">{t('Progress saved')}</span>}
          {saveState === 'error' && <span className="text-red-700">{t('Not saved, will retry on submit')}</span>}
        </div>
      </div>
      <div className="mb-2 flex flex-col gap-0.5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <span>{t('{n} of {total} answered', { n: answeredCount, total: questions.length })}</span>
        <span>{t('Closes {date}', { date: formatDateTime(quiz.closes_at) })}</span>
      </div>
      <ProgressBar value={answeredCount} max={questions.length} label={t('Questions answered')} />
      <nav className="mt-4 flex gap-2" aria-label={t('Question navigation')}>
        {questions.map((q, i) => (
          <button key={q.quiz_question_id} onClick={() => { setIndex(i); setView('question'); }}
            aria-label={answers[q.quiz_question_id] ? t('Go to question {n} (answered)', { n: i + 1 }) : t('Go to question {n}', { n: i + 1 })}
            aria-current={view === 'question' && i === index ? 'step' : undefined}
            className={cx('h-10 w-10 rounded-xl text-sm font-bold ring-1 transition-colors',
              view === 'question' && i === index ? 'bg-navy-800 text-white ring-navy-800'
                : answers[q.quiz_question_id] ? 'bg-teal-50 text-teal-700 ring-teal-100' : 'bg-white text-slate-600 ring-navy-100')}>
            {i + 1}
          </button>
        ))}
      </nav>

      <Card className="mt-6">
        {view === 'question' && current && (
          <>
            <QuestionCard question={current} total={questions.length} selected={answers[current.quiz_question_id]} onSelect={select} />
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
                <Icon name="arrowLeft" className="h-4 w-4 rtl:rotate-180" /> {t('Previous')}
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setView('review')}>{t('Review Answers')}</Button>
                {index < questions.length - 1 ? (
                  <Button onClick={() => setIndex((i) => i + 1)}>{t('Next')} <Icon name="arrowRight" className="h-4 w-4 rtl:rotate-180" /></Button>
                ) : (
                  <Button variant="teal" onClick={() => setView('review')}>{t('Finish')}</Button>
                )}
              </div>
            </div>
          </>
        )}

        {view === 'review' && (
          <div>
            <h2 className="text-xl font-bold text-navy-900">{t('Review your answers')}</h2>
            <p className="mt-1 text-sm text-slate-600">{t('Check your choices before submitting. You can only submit once.')}</p>
            <ol className="mt-5 space-y-3">
              {questions.map((q, i) => {
                const chosen = q.options.find((o) => o.id === answers[q.quiz_question_id]);
                return (
                  <li key={q.quiz_question_id} className="flex items-start justify-between gap-3 rounded-xl bg-surface p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy-900">{i + 1}. {pick(q.question_text, q.question_text_ar)}</p>
                      <p className={cx('mt-1 text-sm', chosen ? 'text-teal-700' : 'text-amber-700')}>{chosen ? pick(chosen.text, chosen.text_ar) : t('Not answered yet')}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => { setIndex(i); setView('question'); }}>{t('Change')}</Button>
                  </li>
                );
              })}
            </ol>
            {unanswered > 0 && <div className="mt-4"><Alert tone="amber">{unanswered > 1 ? t('You have {n} unanswered questions. Unanswered questions score zero.', { n: unanswered }) : t('You have 1 unanswered question. Unanswered questions score zero.')}</Alert></div>}
            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <Button variant="secondary" onClick={() => setView('question')}><Icon name="arrowLeft" className="h-4 w-4 rtl:rotate-180" /> {t('Back to questions')}</Button>
              <Button variant="teal" size="lg" onClick={() => setConfirming(true)}>{t('Submit Quiz')}</Button>
            </div>
          </div>
        )}
        {actionError && <div className="mt-4"><Alert tone="red">{actionError}</Alert></div>}
      </Card>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <Card className="w-full max-w-md">
            <h2 id="confirm-title" className="text-lg font-bold text-navy-900">{t('Submit your answers?')}</h2>
            <p className="mt-2 text-slate-600">
              {t('You answered {n} of {total} questions. After submitting you cannot change your answers.', { n: answeredCount, total: questions.length })}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>{t('Keep reviewing')}</Button>
              <Button variant="teal" onClick={submit} loading={busy} autoFocus>{t('Yes, submit')}</Button>
            </div>
          </Card>
        </div>
      )}
    </Container>
  );
}
