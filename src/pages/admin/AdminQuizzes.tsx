import { useAsync } from '../../hooks/useAsync';
import { listQuizzes } from '../../services/admin';
import { formatDateTime } from '../../lib/time';
import type { AdminQuiz } from '../../types/domain';
import { Alert, Badge, ButtonLink, Card, EmptyState, LoadingBlock, PageHeader } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';

export function statusBadge(q: Pick<AdminQuiz, 'status' | 'phase'>) {
  if (q.status === 'draft') return <Badge tone="gray">Draft</Badge>;
  if (q.phase === 'open') return <Badge tone="teal">Published · open</Badge>;
  if (q.phase === 'upcoming') return <Badge tone="amber">Scheduled</Badge>;
  return <Badge tone="blue">Closed</Badge>;
}

export function AdminQuizzes() {
  const { data, loading, error } = useAsync(listQuizzes);
  return (
    <>
      <PageHeader title="Weekly quizzes" subtitle="All times are Asia/Muscat. Quizzes open and close automatically on schedule."
        actions={<ButtonLink to="/admin/quizzes/new" size="sm"><Icon name="plus" className="h-4 w-4" />New quiz</ButtonLink>} />
      {loading ? <LoadingBlock /> : error ? <Alert tone="red">{error.message}</Alert> : !data?.length ? <EmptyState title="No quizzes yet" /> : (
        <div className="space-y-3">
          {data.map((q) => (
            <Card key={q.id} className="p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-teal-600">Week {q.week_number}</span>{statusBadge(q)}{q.status !== 'draft' && (q.results_published_at ? <Badge tone="green">Results published</Badge> : <Badge tone="amber">Results hidden</Badge>)}{q.is_sample && <Badge tone="gray">Sample</Badge>}</div>
                  <p className="mt-1 font-semibold text-navy-900">{q.title}</p>
                  <p className="text-sm text-slate-500">{formatDateTime(q.opens_at)} → {formatDateTime(q.closes_at)}</p>
                  <p className="mt-1 text-xs text-slate-500">{q.question_count}/5 questions · {q.started_count} started · {q.submitted_count} submitted{q.average_score !== null ? ` · avg ${q.average_score}/5` : ''}</p>
                </div>
                <ButtonLink to={`/admin/quizzes/${q.id}`} size="sm" variant="secondary">Manage</ButtonLink>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
