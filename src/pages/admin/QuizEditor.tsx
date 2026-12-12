import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync';
import {
  autoSelectQuestions, closeQuiz, deleteQuiz, getQuiz, listCategories, listQuestions, listQuizzes,
  publishQuiz, publishResults, saveQuiz, setQuizQuestions, unpublishQuiz, unpublishResults,
} from '../../services/admin';
import { fromMuscatInput, toMuscatInput, formatDateTime } from '../../lib/time';
import { toAppError } from '../../lib/errors';
import type { AdminQuiz, Difficulty } from '../../types/domain';
import { Alert, Badge, Button, Card, Field, Input, LoadingBlock, PageHeader, Select, Textarea, cx } from '../../components/ui/primitives';
import { statusBadge } from './AdminQuizzes';

const LETTERS = ['A', 'B', 'C', 'D'];

function QuizDetailsForm({ quiz, nextWeek, onSaved }: { quiz?: AdminQuiz; nextWeek: number; onSaved: (q: AdminQuiz) => void }) {
  const [form, setForm] = useState({
    week_number: String(quiz?.week_number ?? nextWeek),
    title: quiz?.title ?? `Week ${nextWeek}: `,
    topic: quiz?.topic ?? '',
    description: quiz?.description ?? '',
    title_ar: quiz?.title_ar ?? '',
    topic_ar: quiz?.topic_ar ?? '',
    description_ar: quiz?.description_ar ?? '',
    opens: toMuscatInput(quiz?.opens_at),
    closes: toMuscatInput(quiz?.closes_at),
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = quiz?.status === 'closed';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!form.opens || !form.closes) { setError('Opening and closing times are required.'); return; }
    setBusy(true);
    try {
      const q = await saveQuiz(quiz?.id ?? null, {
        week_number: Number(form.week_number), title: form.title.trim(), topic: form.topic.trim(),
        description: form.description.trim(),
        title_ar: form.title_ar.trim(), topic_ar: form.topic_ar.trim(), description_ar: form.description_ar.trim(),
        opens_at: fromMuscatInput(form.opens), closes_at: fromMuscatInput(form.closes),
      });
      setSaved(true);
      onSaved(q);
    } catch (err) {
      setError(toAppError(err).message);
    } finally { setBusy(false); }
  }

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Card>
      <h2 className="font-semibold text-navy-900">Quiz details</h2>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Week number" htmlFor="week"><Input id="week" type="number" min={1} value={form.week_number} disabled={locked} onChange={(e) => set('week_number', e.target.value)} /></Field>
        <Field label="Topic" htmlFor="topic"><Input id="topic" value={form.topic} disabled={locked} onChange={(e) => set('topic', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Quiz title" htmlFor="title"><Input id="title" value={form.title} disabled={locked} onChange={(e) => set('title', e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Short description" htmlFor="desc"><Textarea id="desc" rows={2} value={form.description} disabled={locked} onChange={(e) => set('description', e.target.value)} /></Field></div>
        <div dir="rtl" lang="ar" className="grid gap-4 rounded-xl bg-surface p-4 sm:col-span-2 sm:grid-cols-2">
          <p className="text-sm font-semibold text-navy-900 sm:col-span-2" dir="ltr" lang="en">Arabic version <span className="font-normal text-slate-500">(optional, shown to participants who choose Arabic)</span></p>
          <Field label="الموضوع" htmlFor="topic-ar"><Input id="topic-ar" value={form.topic_ar} disabled={locked} onChange={(e) => set('topic_ar', e.target.value)} /></Field>
          <Field label="عنوان الاختبار" htmlFor="title-ar"><Input id="title-ar" value={form.title_ar} disabled={locked} onChange={(e) => set('title_ar', e.target.value)} placeholder={`الأسبوع ${form.week_number}: `} /></Field>
          <div className="sm:col-span-2"><Field label="وصف قصير" htmlFor="desc-ar"><Textarea id="desc-ar" rows={2} value={form.description_ar} disabled={locked} onChange={(e) => set('description_ar', e.target.value)} /></Field></div>
        </div>
        <Field label="Opens (Asia/Muscat)" htmlFor="opens"><Input id="opens" type="datetime-local" value={form.opens} disabled={locked} onChange={(e) => set('opens', e.target.value)} /></Field>
        <Field label="Closes (Asia/Muscat)" htmlFor="closes"><Input id="closes" type="datetime-local" value={form.closes} disabled={locked} onChange={(e) => set('closes', e.target.value)} /></Field>
        {error && <div className="sm:col-span-2"><Alert tone="red">{error}</Alert></div>}
        {saved && <div className="sm:col-span-2"><Alert tone="green">Quiz details saved.</Alert></div>}
        {!locked && <div className="sm:col-span-2"><Button type="submit" loading={busy}>{quiz ? 'Save details' : 'Create quiz'}</Button></div>}
      </form>
    </Card>
  );
}

function QuestionSelector({ quiz, onChange }: { quiz: AdminQuiz; onChange: (q: AdminQuiz) => void }) {
  const editable = quiz.status === 'draft' && quiz.started_count === 0;
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [auto, setAuto] = useState({ topic: quiz.topic, categoryId: '', difficulty: '', avoid: '4' });
  const [picked, setPicked] = useState<string[]>(quiz.questions.map((q) => q.question_id));
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const categories = useAsync(listCategories);
  const bank = useAsync(() => listQuestions({ status: 'active' }), [], editable && mode === 'manual');
  const topics = useMemo(() => Array.from(new Set((bank.data ?? []).map((q) => q.topic))).sort(), [bank.data]);

  useEffect(() => { setPicked(quiz.questions.map((q) => q.question_id)); }, [quiz.questions]);

  async function runAuto() {
    setBusy(true); setError(null); setNote(null);
    try {
      const q = await autoSelectQuestions(quiz.id, {
        topic: auto.topic.trim() || null, categoryId: auto.categoryId ? Number(auto.categoryId) : null,
        difficulty: (auto.difficulty || null) as Difficulty | null, avoidRecentWeeks: Number(auto.avoid) || 0,
      });
      setNote(q.selection_note ?? null);
      onChange(q);
    } catch (err) { setError(toAppError(err).message); } finally { setBusy(false); }
  }

  async function saveManual() {
    setBusy(true); setError(null); setNote(null);
    try { onChange(await setQuizQuestions(quiz.id, picked)); }
    catch (err) { setError(toAppError(err).message); } finally { setBusy(false); }
  }

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 5 ? [...p, id] : p));
  const filtered = (bank.data ?? []).filter((q) => !search || `${q.code} ${q.topic} ${q.question_text}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-navy-900">Questions ({quiz.questions.length}/5)</h2>
        {editable && (
          <div className="flex rounded-xl bg-navy-50 p-1 text-sm">
            {(['auto', 'manual'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={cx('rounded-lg px-3 py-1.5 font-medium', mode === m ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600')}>
                {m === 'auto' ? 'Automatic' : 'Manual'}
              </button>
            ))}
          </div>
        )}
      </div>
      {!editable && <p className="mt-2 text-sm text-slate-500">Questions are locked because the quiz is {quiz.status === 'draft' ? 'already started' : 'published'}. Move it back to draft (only possible before anyone starts) to change them.</p>}

      {editable && mode === 'auto' && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Topic" htmlFor="a-topic"><Input id="a-topic" value={auto.topic} onChange={(e) => setAuto({ ...auto, topic: e.target.value })} placeholder="Any topic" /></Field>
          <Field label="Category" htmlFor="a-cat">
            <Select id="a-cat" value={auto.categoryId} onChange={(e) => setAuto({ ...auto, categoryId: e.target.value })}>
              <option value="">Any</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Difficulty" htmlFor="a-diff">
            <Select id="a-diff" value={auto.difficulty} onChange={(e) => setAuto({ ...auto, difficulty: e.target.value })}>
              <option value="">Any</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </Select>
          </Field>
          <Field label="Avoid questions used within (weeks)" htmlFor="a-avoid"><Input id="a-avoid" type="number" min={0} max={52} value={auto.avoid} onChange={(e) => setAuto({ ...auto, avoid: e.target.value })} /></Field>
          <div className="sm:col-span-2 lg:col-span-4"><Button onClick={runAuto} loading={busy}>Select 5 questions automatically</Button></div>
        </div>
      )}

      {editable && mode === 'manual' && (
        <div className="mt-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input placeholder="Filter questions" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter questions" />
            <Select aria-label="Topic" onChange={(e) => setSearch(e.target.value)} value=""><option value="">Filter by topic…</option>{topics.map((t) => <option key={t}>{t}</option>)}</Select>
          </div>
          <p className="mt-2 text-sm text-slate-600">{picked.length}/5 selected, in display order.</p>
          <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto rounded-xl ring-1 ring-navy-100">
            {filtered.map((q) => {
              const pos = picked.indexOf(q.id);
              return (
                <li key={q.id}>
                  <label className={cx('flex cursor-pointer items-start gap-3 px-3 py-2 text-sm', pos >= 0 && 'bg-brand-50')}>
                    <input type="checkbox" className="mt-1" checked={pos >= 0} onChange={() => toggle(q.id)} disabled={pos < 0 && picked.length >= 5} />
                    <span className="min-w-0 flex-1"><span className="font-mono text-xs text-slate-500">{q.code}</span> {q.question_text}
                      <span className="block text-xs text-slate-500">{q.topic} · {q.difficulty} · used {q.usage.length}×{q.usage.length ? ` (last week ${Math.max(...q.usage.map((u) => u.week_number))})` : ''}</span></span>
                    {pos >= 0 && <Badge tone="blue">#{pos + 1}</Badge>}
                  </label>
                </li>
              );
            })}
          </ul>
          <Button className="mt-3" onClick={saveManual} loading={busy} disabled={picked.length !== 5}>Save selection</Button>
        </div>
      )}

      {note && <div className="mt-4"><Alert tone="blue">{note}</Alert></div>}
      {error && <div className="mt-4"><Alert tone="red">{error}</Alert></div>}

      <h3 className="mt-6 text-sm font-semibold uppercase tracking-wider text-slate-500">Preview (with answers)</h3>
      {quiz.questions.length === 0 ? <p className="mt-2 text-sm text-slate-500">No questions selected yet.</p> : (
        <ol className="mt-3 space-y-3">
          {quiz.questions.map((q) => (
            <li key={q.question_id} className="rounded-xl bg-surface p-4">
              <p className="text-sm font-semibold text-navy-900">{q.position}. {q.question_text} <span className="font-mono text-xs font-normal text-slate-500">({q.code} v{q.version})</span></p>
              <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
                {q.options.map((o, i) => <li key={i} className={cx(q.correct_option === LETTERS[i] && 'font-semibold text-emerald-700')}>{LETTERS[i]}. {o}{q.correct_option === LETTERS[i] ? ' ✓' : ''}</li>)}
              </ul>
              <p className="mt-2 text-xs text-slate-600">{q.explanation} <a href={q.reference_url} className="text-brand-700 underline" target="_blank" rel="noopener noreferrer">Reference</a></p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function QuizEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const existing = useAsync(() => getQuiz(id!), [id], Boolean(id));
  const all = useAsync(listQuizzes, [], !id);
  const [quiz, setQuiz] = useState<AdminQuiz | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (existing.data) setQuiz(existing.data); }, [existing.data]);

  if (id && existing.loading) return <LoadingBlock />;
  if (existing.error) return <Alert tone="red">{existing.error.message}</Alert>;
  const nextWeek = Math.max(0, ...(all.data ?? []).map((q) => q.week_number)) + 1;

  async function act(fn: (quizId: string) => Promise<AdminQuiz | void>, after?: () => void) {
    if (!quiz) return;
    setBusy(true); setError(null);
    try {
      const r = await fn(quiz.id);
      if (r) setQuiz(r);
      after?.();
    } catch (err) { setError(toAppError(err).message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title={quiz ? `Week ${quiz.week_number}` : 'New weekly quiz'}
        subtitle={quiz ? <span className="flex flex-wrap items-center gap-2">{statusBadge(quiz)} <span className="text-sm">{formatDateTime(quiz.opens_at)} → {formatDateTime(quiz.closes_at)}</span></span> : 'Create the quiz, then choose its five questions.'}
        actions={quiz && <>
          {quiz.status === 'draft' && <Button size="sm" variant="teal" loading={busy} onClick={() => act(publishQuiz)} disabled={quiz.questions.length !== 5}>Publish</Button>}
          {(quiz.status === 'scheduled' || quiz.status === 'published') && quiz.started_count === 0 && <Button size="sm" variant="secondary" loading={busy} onClick={() => act(unpublishQuiz)}>Back to draft</Button>}
          {(quiz.status === 'scheduled' || quiz.status === 'published') && <Button size="sm" variant="danger" loading={busy} onClick={() => act(closeQuiz)}>Close quiz now</Button>}
          {quiz.status === 'draft' && quiz.started_count === 0 && <Button size="sm" variant="ghost" loading={busy} onClick={() => act(deleteQuiz, () => navigate('/admin/quizzes'))}>Delete</Button>}
        </>} />
      {error && <div className="mb-4"><Alert tone="red">{error}</Alert></div>}
      {quiz && quiz.status === 'draft' && quiz.questions.length !== 5 && <div className="mb-4"><Alert tone="amber">Select exactly five questions before publishing.</Alert></div>}
      {quiz && quiz.status !== 'draft' && <ResultsPanel quiz={quiz} busy={busy} onPublish={() => act(publishResults)} onHide={() => act(unpublishResults)} />}
      <div className="space-y-6">
        <QuizDetailsForm key={quiz?.id ?? 'new'} quiz={quiz} nextWeek={nextWeek} onSaved={(q) => { setQuiz(q); if (!id) navigate(`/admin/quizzes/${q.id}`, { replace: true }); }} />
        {quiz && <QuestionSelector quiz={quiz} onChange={setQuiz} />}
        {quiz && <p className="text-sm text-slate-500">{quiz.started_count} started · {quiz.submitted_count} submitted{quiz.average_score !== null ? ` · average ${quiz.average_score}/5` : ''}</p>}
      </div>
    </>
  );
}

/** Participants see scores, correct answers and explanations only after this is published. */
function ResultsPanel({ quiz, busy, onPublish, onHide }: { quiz: AdminQuiz; busy: boolean; onPublish: () => void; onHide: () => void }) {
  const published = !!quiz.results_published_at;
  const closed = quiz.phase === 'closed';
  return (
    <Card className="mb-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5" data-testid="results-panel">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-navy-900">Results</h2>
          {published ? <Badge tone="green">Published</Badge> : <Badge tone="amber">Hidden</Badge>}
        </div>
        <p className="mt-1 text-sm text-slate-600">
          {published
            ? `Participants can see their scores, the correct answers and explanations (published ${formatDateTime(quiz.results_published_at!)}).`
            : closed
              ? 'Participants cannot see their scores or the correct answers yet. Publish when you are ready.'
              : 'Scores and correct answers stay hidden. You can publish them after the quiz closes.'}
        </p>
      </div>
      {published
        ? <Button size="sm" variant="secondary" loading={busy} onClick={onHide}>Hide results</Button>
        : <Button size="sm" variant="teal" loading={busy} onClick={onPublish} disabled={!closed}>Publish results</Button>}
    </Card>
  );
}
