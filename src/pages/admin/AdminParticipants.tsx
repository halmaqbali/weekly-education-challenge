import { Fragment, useState } from 'react';
import { useAsync } from '../../hooks/useAsync';
import { deleteParticipant, listParticipants, participantHistory } from '../../services/admin';
import { formatDate } from '../../lib/time';
import { toAppError } from '../../lib/errors';
import type { AdminParticipant } from '../../types/domain';
import { Alert, Badge, Button, Card, Input, LoadingBlock, PageHeader } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';

const PAGE = 50;

function History({ userId }: { userId: string }) {
  const { data, loading, error } = useAsync(() => participantHistory(userId), [userId]);
  if (loading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (error || !data) return <Alert tone="red">{error?.message}</Alert>;
  return (
    <div className="text-sm">
      <p className="text-slate-600">Streak {data.stats.current_streak} (best {data.stats.best_streak}) · average {data.stats.average_score}/5</p>
      {data.attempts.length === 0 ? <p className="mt-1 text-slate-500">No participation yet.</p> : (
        <ul className="mt-2 space-y-1">
          {data.attempts.map((a, i) => (
            <li key={i}>Week {String(a.week_number)}: {String(a.title)} · {a.status === 'submitted' ? `${String(a.score)}/5` : 'in progress'}{a.submitted_at ? ` · ${formatDate(String(a.submitted_at))}` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminParticipants() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const { data, loading, error, reload } = useAsync(() => listParticipants(query, PAGE, page * PAGE), [query, page]);

  async function remove(p: AdminParticipant) {
    if (prompt(`Type DELETE to permanently delete ${p.full_name} (${p.email}) and all their data.`) !== 'DELETE') return;
    try {
      await deleteParticipant(p.id);
      setMessage({ tone: 'green', text: `${p.full_name} was deleted.` });
      await reload();
    } catch (err) { setMessage({ tone: 'red', text: toAppError(err).message }); }
  }

  return (
    <>
      <PageHeader title="Participants" subtitle={data ? `${data.total} registered` : undefined} />
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); setQuery(search); }}>
        <Input placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search participants" />
        <Button type="submit" variant="secondary"><Icon name="search" className="h-4 w-4" />Search</Button>
      </form>
      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      {loading ? <LoadingBlock /> : error ? <Alert tone="red">{error.message}</Alert> : (
        <Card className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Verified</th><th className="px-4 py-3">Registered</th><th className="px-4 py-3">Quizzes</th><th className="px-4 py-3">Points</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {data!.rows.map((p) => (
                <Fragment key={p.id}>
                  <tr>
                    <td className="px-4 py-3 font-medium text-navy-900">{p.full_name} {p.is_admin && <Badge tone="blue">Admin</Badge>}</td>
                    <td className="px-4 py-3">{p.email}</td>
                    <td className="px-4 py-3">{p.verified ? <Badge tone="green">Verified</Badge> : <Badge tone="amber">Pending</Badge>}</td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(p.registered_at)}</td>
                    <td className="px-4 py-3">{p.quizzes_completed}</td>
                    <td className="px-4 py-3 font-semibold">{p.total_points}</td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setOpen(open === p.id ? null : p.id)}>History</Button>
                      {!p.is_admin && <Button size="sm" variant="ghost" className="text-red-700" onClick={() => remove(p)}>Delete</Button>}
                    </td>
                  </tr>
                  {open === p.id && <tr><td colSpan={7} className="bg-surface px-4 py-3"><History userId={p.id} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between px-4 py-3 text-sm">
            <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span>Page {page + 1} of {Math.max(1, Math.ceil(data!.total / PAGE))}</span>
            <Button size="sm" variant="secondary" disabled={(page + 1) * PAGE >= data!.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </Card>
      )}
    </>
  );
}
