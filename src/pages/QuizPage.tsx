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
      setView('question');
    } catch (err) {
      setActionError(toAppError(err).message);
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

  if (loading) return <LoadingBlock label="Loading your challenge…" />;
  if (error) return <Container className="max-w-3xl"><Alert tone="red" title="Something went wrong">{error}</Alert></Container>;
  if (!quizId || !payload) {
    return (
      <Container className="max-w-3xl">
        <EmptyState icon="calendar" title="No challenge is available right now">The next weekly challenge will appear here when it opens.</EmptyState>
      </Container>
    );
  }

  const { quiz, attempt, participant_name: name } = payload;

  // ---- Just submitted -------------------------------------------------------
  if (result) {
    return (
      <Container className="max-w-3xl space-y-6">
        <ResultSummary name={result.participant_name} quizTitle={result.quiz_title} score={result.score}
          maxScore={result.max_score} newAchievements={result.new_achievements} />
        <Alert tone="blue" title="Correct answers and explanations">
          To keep the challenge fair, answers are revealed after the quiz closes on {formatDateTime(quiz.closes_at)}.
        </Alert>
        <div className="flex flex-wrap justify-center gap-3">
          <ButtonLink to="/dashboard">Go to my dashboard</ButtonLink>
          <ButtonLink to="/" variant="secondary">Back to home</ButtonLink>
        </div>
      </Container>
    );
  }

  // ---- Already submitted ----------------------------------------------------
  if (attempt?.status === 'submitted') {
    return (
      <Container className="max-w-3xl space-y-6">
        <ResultSummary name={name} quizTitle={quiz.title} score={attempt.score ?? 0} maxScore={attempt.max_score} submittedAt={attempt.submitted_at} />
        {payload.review_available ? (
          <>
            <h2 className="text-xl font-bold text-navy-900">Review your answers</h2>
            <QuizReview questions={questions} />
          </>
        ) : (
          <Alert tone="blue" title="Review opens after the quiz closes">
            You'll be able to see the correct answers, explanations and official references after {formatDateTime(quiz.closes_at)}.
          </Alert>
        )}
        <div className="flex justify-center"><ButtonLink to="/dashboard" variant="secondary">My dashboard</ButtonLink></div>
      </Container>
    );
  }

  // ---- Not started ----------------------------------------------------------
  if (!attempt) {
    const needsPrivacy = actionError?.includes('privacy policy');
    return (
      <Container className="max-w-3xl">
        <Card>
          <p className="text-sm font-semibold text-teal-600">Week {quiz.week_number} · {quiz.topic}</p>
          <h1 className="mt-1 text-2xl font-bold text-navy-900 sm:text-3xl">{quiz.title}</h1>
          <p className="mt-2 text-slate-600">Hello {name}! {quiz.description}</p>
          {quiz.phase === 'open' && (
            <>
              <ul className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
                {[['list', '5 multiple-choice questions'], ['clock', 'Progress saves automatically'], ['shield', 'One final submission']].map(([icon, text]) => (
                  <li key={text} className="flex items-center gap-2 rounded-xl bg-surface p-3 text-navy-800"><Icon name={icon!} className="h-5 w-5 text-teal-600" />{text}</li>
                ))}
              </ul>
              <div className="mt-6"><Countdown target={quiz.closes_at} skewMs={skew} label="Time left to take part" /></div>
              {actionError && !needsPrivacy && <div className="mt-4"><Alert tone="red">{actionError}</Alert></div>}
              {needsPrivacy ? (
                <div className="mt-6 space-y-3">
                  <Alert tone="amber">Please accept the <Link to="/privacy" className="underline" target="_blank">privacy policy</Link> to take part.</Alert>
                  <Button size="lg" onClick={() => begin(true)} loading={busy}>Accept and start</Button>
                </div>
              ) : (
                <Button size="lg" variant="teal" className="mt-6 w-full sm:w-auto" onClick={() => begin()} loading={busy}>
                  Start Challenge <Icon name="arrowRight" />
                </Button>
              )}
            </>
          )}
          {quiz.phase === 'upcoming' && <div className="mt-6"><Countdown target={quiz.opens_at} skewMs={skew} label="Opens in" /></div>}
          {quiz.phase === 'closed' && <div className="mt-6"><Alert tone="amber">This quiz closed on {formatDateTime(quiz.closes_at)}. Join next week's challenge!</Alert></div>}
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
          <p className="truncate text-sm text-slate-500">Participant: <span className="font-semibold text-navy-900">{name}</span></p>
          <h1 className="text-lg font-bold text-navy-900 sm:text-xl">{quiz.title}</h1>
        </div>
        <div className="text-right text-xs text-slate-500" aria-live="polite">
          {saveState === 'saving' && 'Saving…'}
          {saveState === 'saved' && <span className="text-teal-700">Progress saved</span>}
          {saveState === 'error' && <span className="text-red-700">Not saved, will retry on submit</span>}
        </div>
      </div>
      <div className="mb-2 flex flex-col gap-0.5 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <span>{answeredCount} of {questions.length} answered</span>
        <span>Closes {formatDateTime(quiz.closes_at)}</span>
      </div>
      <ProgressBar value={answeredCount} max={questions.length} label="Questions answered" />
      <nav className="mt-4 flex gap-2" aria-label="Question navigation">
        {questions.map((q, i) => (
          <button key={q.quiz_question_id} onClick={() => { setIndex(i); setView('question'); }}
            aria-label={`Go to question ${i + 1}${answers[q.quiz_question_id] ? ' (answered)' : ''}`}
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
                <Icon name="arrowLeft" className="h-4 w-4" /> Previous
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setView('review')}>Review Answers</Button>
                {index < questions.length - 1 ? (
                  <Button onClick={() => setIndex((i) => i + 1)}>Next <Icon name="arrowRight" className="h-4 w-4" /></Button>
                ) : (
                  <Button variant="teal" onClick={() => setView('review')}>Finish</Button>
                )}
              </div>
            </div>
          </>
        )}

        {view === 'review' && (
          <div>
            <h2 className="text-xl font-bold text-navy-900">Review your answers</h2>
            <p className="mt-1 text-sm text-slate-600">Check your choices before submitting. You can only submit once.</p>
            <ol className="mt-5 space-y-3">
              {questions.map((q, i) => {
                const chosen = q.options.find((o) => o.id === answers[q.quiz_question_id]);
                return (
                  <li key={q.quiz_question_id} className="flex items-start justify-between gap-3 rounded-xl bg-surface p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-navy-900">{i + 1}. {q.question_text}</p>
                      <p className={cx('mt-1 text-sm', chosen ? 'text-teal-700' : 'text-amber-700')}>{chosen ? chosen.text : 'Not answered yet'}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => { setIndex(i); setView('question'); }}>Change</Button>
                  </li>
                );
              })}
            </ol>
            {unanswered > 0 && <div className="mt-4"><Alert tone="amber">You have {unanswered} unanswered question{unanswered > 1 ? 's' : ''}. Unanswered questions score zero.</Alert></div>}
            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <Button variant="secondary" onClick={() => setView('question')}><Icon name="arrowLeft" className="h-4 w-4" /> Back to questions</Button>
              <Button variant="teal" size="lg" onClick={() => setConfirming(true)}>Submit Quiz</Button>
            </div>
          </div>
        )}
        {actionError && <div className="mt-4"><Alert tone="red">{actionError}</Alert></div>}
      </Card>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <Card className="w-full max-w-md">
            <h2 id="confirm-title" className="text-lg font-bold text-navy-900">Submit your answers?</h2>
            <p className="mt-2 text-slate-600">
              You answered {answeredCount} of {questions.length} questions. After submitting you cannot change your answers.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Keep reviewing</Button>
              <Button variant="teal" onClick={submit} loading={busy} autoFocus>Yes, submit</Button>
            </div>
          </Card>
        </div>
      )}
    </Container>
  );
}
