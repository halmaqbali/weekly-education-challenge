import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync';
import { getQuestion, listCategories, saveQuestion } from '../../services/admin';
import { toAppError } from '../../lib/errors';
import { formatDate } from '../../lib/time';
import type { Difficulty, OptionLetter, QuestionInput, QuestionStatus } from '../../types/domain';
import { Alert, Button, Card, Field, Input, LoadingBlock, PageHeader, Select, Textarea } from '../../components/ui/primitives';
import { QuestionPreview } from './QuestionPreview';

const empty: QuestionInput = {
  category: '', topic: '', difficulty: 'medium', status: 'active', question_text: '',
  options: ['', '', '', ''], correct_option: 'A', explanation: '', reference_url: 'https://',
  question_text_ar: '', options_ar: ['', '', '', ''], explanation_ar: '',
};
const LETTERS: OptionLetter[] = ['A', 'B', 'C', 'D'];

export function QuestionEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const categories = useAsync(listCategories);
  const existing = useAsync(() => getQuestion(id!), [id], Boolean(id));
  const [form, setForm] = useState<QuestionInput>(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    if (existing.data) {
      const q = existing.data;
      setForm({ category: q.category, topic: q.topic, difficulty: q.difficulty, status: q.status, question_text: q.question_text,
        options: [...q.options], correct_option: q.correct_option, explanation: q.explanation, reference_url: q.reference_url, code: q.code,
        question_text_ar: q.question_text_ar ?? '', options_ar: q.options_ar ? [...q.options_ar] : ['', '', '', ''], explanation_ar: q.explanation_ar ?? '' });
    }
  }, [existing.data]);

  useEffect(() => {
    if (!id && categories.data?.[0] && !form.category) setForm((f) => ({ ...f, category: categories.data![0]!.slug }));
  }, [categories.data, id, form.category]);

  if (id && existing.loading) return <LoadingBlock />;
  if (existing.error) return <Alert tone="red">{existing.error.message}</Alert>;

  const set = <K extends keyof QuestionInput>(k: K, v: QuestionInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  function validate(): string | null {
    if (!form.category) return 'Choose a category.';
    if (form.topic.trim().length < 2) return 'Enter a topic.';
    if (form.question_text.trim().length < 5) return 'Enter the question text.';
    if (form.options.some((o) => !o.trim())) return 'All four answer options are required.';
    if (new Set(form.options.map((o) => o.trim().toLowerCase())).size !== 4) return 'Answer options must be different.';
    if (form.explanation.trim().length < 5) return 'Enter an explanation of the correct answer.';
    if (!/^https:\/\/\S+$/.test(form.reference_url.trim())) return 'The reference must be an https:// URL to an official source.';
    const arOptions = form.options_ar ?? [];
    if (arOptions.some((o) => o.trim()) && arOptions.some((o) => !o.trim())) return 'Arabic: fill in all four answer options, or leave them all empty.';
    if (form.question_text_ar?.trim() && form.question_text_ar.trim().length < 5) return 'Arabic question text is too short.';
    return null;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const v = validate();
    if (v) { setError(v); return; }
    setBusy(true);
    setError(null);
    try {
      await saveQuestion(id ?? null, form);
      navigate('/admin/questions');
    } catch (err) {
      setError(toAppError(err).message);
    } finally { setBusy(false); }
  }

  const usedInPublished = existing.data?.usage.some((u) => u.status !== 'draft');

  return (
    <>
      <PageHeader title={id ? `Edit ${existing.data?.code ?? 'question'}` : 'New question'}
        subtitle={id ? `Current version ${existing.data?.version}. Saving content changes creates version ${(existing.data?.version ?? 0) + 1}.` : 'Every question has four options and one correct answer.'} />
      {usedInPublished && <div className="mb-4"><Alert tone="amber">This question is used in a published or closed quiz. That quiz keeps the current version; your edit creates a new version for future quizzes.</Alert></div>}
      <form onSubmit={onSubmit} className="space-y-6">
        <Card className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" htmlFor="category">
            <Select id="category" value={form.category} onChange={(e) => set('category', e.target.value)}>
              {categories.data?.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </Select>
          </Field>
          <Field label="Topic" htmlFor="topic"><Input id="topic" value={form.topic} onChange={(e) => set('topic', e.target.value)} maxLength={120} /></Field>
          <Field label="Difficulty" htmlFor="difficulty">
            <Select id="difficulty" value={form.difficulty} onChange={(e) => set('difficulty', e.target.value as Difficulty)}>
              <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </Select>
          </Field>
          <Field label="Status" htmlFor="status">
            <Select id="status" value={form.status} onChange={(e) => set('status', e.target.value as QuestionStatus)}>
              <option value="active">Active (eligible for quizzes)</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
            </Select>
          </Field>
        </Card>
        <Card className="space-y-4">
          <Field label="Question text" htmlFor="qtext"><Textarea id="qtext" rows={3} value={form.question_text} onChange={(e) => set('question_text', e.target.value)} maxLength={1000} /></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-navy-900">Answer options (select the correct one)</legend>
            <div className="space-y-2">
              {LETTERS.map((L, i) => (
                <div key={L} className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-bold text-slate-600">
                    <input type="radio" name="correct" checked={form.correct_option === L} onChange={() => set('correct_option', L)} aria-label={`Option ${L} is correct`} />{L}
                  </label>
                  <Input value={form.options[i]} aria-label={`Option ${L}`} maxLength={500}
                    onChange={(e) => set('options', form.options.map((o, j) => (j === i ? e.target.value : o)))} />
                </div>
              ))}
            </div>
          </fieldset>
          <Field label="Explanation of the correct answer" htmlFor="expl"><Textarea id="expl" rows={3} value={form.explanation} onChange={(e) => set('explanation', e.target.value)} maxLength={2000} /></Field>
          <Field label="Official reference URL" htmlFor="ref" hint="Link to an official UNESCO or United Nations page that supports the answer.">
            <Input id="ref" type="url" value={form.reference_url} onChange={(e) => set('reference_url', e.target.value)} maxLength={500} />
          </Field>
        </Card>
        <Card className="space-y-4" >
          <div>
            <h2 className="font-semibold text-navy-900">Arabic version <span className="font-normal text-slate-500">(optional)</span></h2>
            <p className="text-sm text-slate-500">Shown to participants who choose Arabic. Options are in the same order as above, so the correct answer is the same letter. If left empty, the English text is shown.</p>
          </div>
          <div dir="rtl" lang="ar" className="space-y-4">
            <Field label="نص السؤال" htmlFor="qtext-ar"><Textarea id="qtext-ar" rows={3} value={form.question_text_ar ?? ''} onChange={(e) => set('question_text_ar', e.target.value)} maxLength={1000} /></Field>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-navy-900">خيارات الإجابة</legend>
              <div className="space-y-2">
                {['أ', 'ب', 'ج', 'د'].map((L, i) => (
                  <div key={L} className="flex items-center gap-3">
                    <span className={`w-6 text-sm font-bold ${form.correct_option === LETTERS[i] ? 'text-emerald-700' : 'text-slate-600'}`}>{L}</span>
                    <Input value={form.options_ar?.[i] ?? ''} aria-label={`Arabic option ${LETTERS[i]}`} maxLength={500}
                      onChange={(e) => set('options_ar', (form.options_ar ?? ['', '', '', '']).map((o, j) => (j === i ? e.target.value : o)))} />
                  </div>
                ))}
              </div>
            </fieldset>
            <Field label="شرح الإجابة الصحيحة" htmlFor="expl-ar"><Textarea id="expl-ar" rows={3} value={form.explanation_ar ?? ''} onChange={(e) => set('explanation_ar', e.target.value)} maxLength={2000} /></Field>
          </div>
        </Card>
        {error && <Alert tone="red">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy}>{id ? 'Save changes' : 'Create question'}</Button>
          <Button variant="secondary" onClick={() => setPreview(true)}>Preview</Button>
          <Button variant="ghost" onClick={() => navigate('/admin/questions')}>Cancel</Button>
        </div>
      </form>
      {existing.data?.versions && existing.data.versions.length > 0 && (
        <Card className="mt-6">
          <h2 className="font-semibold text-navy-900">Version history</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {existing.data.versions.map((v) => <li key={v.version}><span className="font-semibold">v{v.version}</span> · {formatDate(v.created_at)} · {v.question_text}</li>)}
          </ul>
          <h2 className="mt-5 font-semibold text-navy-900">Usage history</h2>
          {existing.data.usage.length === 0 ? <p className="mt-2 text-sm text-slate-500">Not used in any quiz yet.</p> : (
            <ul className="mt-2 space-y-1 text-sm">{existing.data.usage.map((u) => <li key={u.quiz_id}>Week {u.week_number}: {u.title} ({u.status}, v{u.version})</li>)}</ul>
          )}
        </Card>
      )}
      {preview && <QuestionPreview question={form} onClose={() => setPreview(false)} />}
    </>
  );
}
