import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync';
import { listQuizzes, runReport } from '../../services/admin';
import { downloadFile, toCsv } from '../../lib/csv';
import { toAppError } from '../../lib/errors';
import type { ReportKind } from '../../types/domain';
import { Alert, Button, Card, Field, PageHeader, Select } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';

const REPORTS: Array<{ kind: ReportKind; title: string; text: string; perQuiz: boolean }> = [
  { kind: 'participants', title: 'Participant information', text: 'Name, email, verification, registration date, consent, totals.', perQuiz: false },
  { kind: 'results', title: 'Weekly quiz results', text: 'One row per attempt with score and timestamps.', perQuiz: true },
  { kind: 'answers', title: 'Individual answers', text: 'Every selected answer with the correct answer.', perQuiz: true },
  { kind: 'participation', title: 'Participation statistics', text: 'Started, submitted, completion rate and averages per week.', perQuiz: true },
  { kind: 'question_performance', title: 'Question-level performance', text: 'Responses and correct rate for each question in each quiz.', perQuiz: true },
];

export function AdminReports() {
  const quizzes = useAsync(listQuizzes);
  const [quizId, setQuizId] = useState('');
  const [busy, setBusy] = useState<ReportKind | null>(null);
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  async function download(kind: ReportKind, perQuiz: boolean) {
    setBusy(kind); setMessage(null);
    try {
      const rows = await runReport(kind, perQuiz ? quizId || null : null);
      const stamp = new Date().toISOString().slice(0, 10);
      const week = perQuiz && quizId ? `-week-${quizzes.data?.find((q) => q.id === quizId)?.week_number}` : '';
      downloadFile(`${kind}${week}-${stamp}.csv`, toCsv(rows));
      setMessage({ tone: 'green', text: `Downloaded ${rows.length} row(s).` });
    } catch (err) { setMessage({ tone: 'red', text: toAppError(err).message }); } finally { setBusy(null); }
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="CSV exports open in Excel, Google Sheets or Numbers. Exports are recorded in the audit log." />
      <Card className="mb-4 max-w-md">
        <Field label="Limit quiz reports to" htmlFor="quiz">
          <Select id="quiz" value={quizId} onChange={(e) => setQuizId(e.target.value)}>
            <option value="">All weeks</option>
            {quizzes.data?.map((q) => <option key={q.id} value={q.id}>Week {q.week_number}: {q.title}</option>)}
          </Select>
        </Field>
      </Card>
      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map((r) => (
          <Card key={r.kind}>
            <h2 className="font-semibold text-navy-900">{r.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{r.text}</p>
            <Button className="mt-4" size="sm" variant="secondary" loading={busy === r.kind} onClick={() => download(r.kind, r.perQuiz)}>
              <Icon name="download" className="h-4 w-4" />Download CSV
            </Button>
          </Card>
        ))}
      </div>
    </>
  );
}
