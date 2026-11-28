import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync';
import { exportQuestions, importQuestions, listCategories, listQuestions, setQuestionStatus, type QuestionFilters } from '../../services/admin';
import { parseQuestionCsv, parseQuestionJson, questionsToCsvRows, QUESTION_CSV_COLUMNS, type ImportResult } from '../../lib/questionImport';
import { downloadFile, toCsv } from '../../lib/csv';
import { toAppError } from '../../lib/errors';
import type { AdminQuestion, Difficulty, QuestionStatus } from '../../types/domain';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, Input, LoadingBlock, PageHeader, Select } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';
import { QuestionPreview } from './QuestionPreview';

export function AdminQuestions() {
  const [filters, setFilters] = useState<QuestionFilters>({ status: 'active' });
  const [search, setSearch] = useState('');
  const categories = useAsync(listCategories);
  const questions = useAsync(() => listQuestions(filters), [JSON.stringify(filters)]);
  const [preview, setPreview] = useState<AdminQuestion | null>(null);
  const [importState, setImportState] = useState<ImportResult | null>(null);
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const topics = useMemo(() => Array.from(new Set((questions.data ?? []).map((q) => q.topic))).sort(), [questions.data]);

  async function onFile(file: File) {
    const text = await file.text();
    setImportState(file.name.toLowerCase().endsWith('.csv') ? parseQuestionCsv(text) : parseQuestionJson(text));
    setMessage(null);
  }

  async function confirmImport() {
    if (!importState) return;
    setBusy(true);
    try {
      const r = await importQuestions(importState.items);
      setMessage({ tone: 'green', text: `Imported: ${r.created} new, ${r.updated} updated.` });
      setImportState(null);
      await questions.reload();
    } catch (err) {
      setMessage({ tone: 'red', text: toAppError(err).message });
    } finally { setBusy(false); }
  }

  async function doExport(format: 'json' | 'csv') {
    const data = await exportQuestions();
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') downloadFile(`question-bank-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json');
    else downloadFile(`question-bank-${stamp}.csv`, toCsv(questionsToCsvRows(data), [...QUESTION_CSV_COLUMNS]));
  }

  async function toggleArchive(q: AdminQuestion) {
    try {
      await setQuestionStatus(q.id, q.status === 'archived' ? 'active' : 'archived');
      await questions.reload();
    } catch (err) { setMessage({ tone: 'red', text: toAppError(err).message }); }
  }

  return (
    <>
      <PageHeader title="Question bank" subtitle="Questions are independent of weekly quizzes. Edits create a new version; past quizzes keep theirs."
        actions={<>
          <ButtonLink to="/admin/questions/new" size="sm"><Icon name="plus" className="h-4 w-4" />New question</ButtonLink>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}><Icon name="upload" className="h-4 w-4" />Import</Button>
          <Button size="sm" variant="secondary" onClick={() => doExport('csv')}><Icon name="download" className="h-4 w-4" />CSV</Button>
          <Button size="sm" variant="secondary" onClick={() => doExport('json')}><Icon name="download" className="h-4 w-4" />JSON</Button>
        </>} />
      <input ref={fileRef} type="file" accept=".csv,.json,application/json,text/csv" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }} />

      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      {importState && (
        <Card className="mb-4">
          <h2 className="font-semibold text-navy-900">Import preview</h2>
          <p className="mt-1 text-sm text-slate-600">{importState.items.length} valid question(s). Rows with an existing code update that question.</p>
          {importState.errors.length > 0 && (
            <div className="mt-3"><Alert tone="red" title="Fix these rows before importing">
              <ul className="list-disc pl-5">{importState.errors.slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>
            </Alert></div>
          )}
          <p className="mt-3 text-xs text-slate-500">CSV columns: {QUESTION_CSV_COLUMNS.join(', ')}</p>
          <div className="mt-4 flex gap-2">
            <Button onClick={confirmImport} loading={busy} disabled={importState.errors.length > 0 || importState.items.length === 0}>Import {importState.items.length} question(s)</Button>
            <Button variant="secondary" onClick={() => setImportState(null)}>Cancel</Button>
          </div>
        </Card>
      )}

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { e.preventDefault(); setFilters((f) => ({ ...f, search })); }}>
          <div className="flex gap-2 lg:col-span-2">
            <Input placeholder="Search text, topic or code" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search questions" />
            <Button type="submit" variant="secondary" aria-label="Search"><Icon name="search" className="h-4 w-4" /></Button>
          </div>
          <Select aria-label="Category" value={filters.categoryId ?? ''} onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value ? Number(e.target.value) : null }))}>
            <option value="">All categories</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select aria-label="Difficulty" value={filters.difficulty ?? ''} onChange={(e) => setFilters((f) => ({ ...f, difficulty: (e.target.value || null) as Difficulty | null }))}>
            <option value="">All difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
          </Select>
          <Select aria-label="Status" value={filters.status ?? ''} onChange={(e) => setFilters((f) => ({ ...f, status: (e.target.value || null) as QuestionStatus | null }))}>
            <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
          </Select>
          <Select aria-label="Topic" className="lg:col-span-2" value={filters.topic ?? ''} onChange={(e) => setFilters((f) => ({ ...f, topic: e.target.value || null }))}>
            <option value="">All topics</option>
            {topics.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </form>
      </Card>

      {questions.loading ? <LoadingBlock /> : questions.error ? <Alert tone="red">{questions.error.message}</Alert> : (questions.data ?? []).length === 0 ? (
        <EmptyState title="No questions match these filters" />
      ) : (
        <div className="space-y-3">
          {questions.data!.map((q) => (
            <Card key={q.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-500">{q.code}</span>
                    <Badge tone="blue">{q.category_name}</Badge>
                    <Badge tone={q.difficulty === 'hard' ? 'red' : q.difficulty === 'medium' ? 'amber' : 'green'}>{q.difficulty}</Badge>
                    <Badge tone={q.status === 'active' ? 'teal' : 'gray'}>{q.status}</Badge>
                    <span className="text-slate-500">v{q.version} · used {q.usage.length}×</span>
                  </div>
                  <p className="mt-2 font-medium text-navy-900">{q.question_text}</p>
                  <p className="mt-1 text-sm text-slate-500">{q.topic}</p>
                  {q.usage.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">Usage: {q.usage.map((u) => `Week ${u.week_number} (v${u.version})`).join(', ')}</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setPreview(q)}><Icon name="eye" className="h-4 w-4" />Preview</Button>
                  <ButtonLink size="sm" variant="secondary" to={`/admin/questions/${q.id}`}>Edit</ButtonLink>
                  <Button size="sm" variant="ghost" onClick={() => toggleArchive(q)}>{q.status === 'archived' ? 'Restore' : 'Archive'}</Button>
                </div>
              </div>
            </Card>
          ))}
          <p className="text-center text-sm text-slate-500">{questions.data!.length} question(s)</p>
        </div>
      )}
      {preview && <QuestionPreview question={preview} onClose={() => setPreview(null)} />}
      <p className="mt-6 text-sm text-slate-500">Tip: open a question to view its full version history. <Link className="underline" to="/admin/quizzes">Go to weekly quizzes</Link></p>
    </>
  );
}
