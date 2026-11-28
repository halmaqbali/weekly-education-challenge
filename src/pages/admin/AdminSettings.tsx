import { useState } from 'react';
import { useAsync } from '../../hooks/useAsync';
import { useAuth } from '../../hooks/useAuth';
import { getSettings, grantAdmin, listAdmins, listAuditLogs, rescheduleSamples, revokeAdmin } from '../../services/admin';
import { formatDateTime } from '../../lib/time';
import { toAppError } from '../../lib/errors';
import { Alert, Button, Card, Field, Input, PageHeader } from '../../components/ui/primitives';

export function AdminSettings() {
  const { user } = useAuth();
  const settings = useAsync(getSettings);
  const admins = useAsync(listAdmins);
  const logs = useAsync(() => listAuditLogs(100));
  const [start, setStart] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  async function run(fn: () => Promise<unknown>, success: string, after?: () => Promise<void>) {
    setMessage(null);
    try { await fn(); setMessage({ tone: 'green', text: success }); await after?.(); await logs.reload(); }
    catch (err) { setMessage({ tone: 'red', text: toAppError(err).message }); }
  }

  const currentStart = typeof settings.data?.sample_start_date === 'string' ? settings.data.sample_start_date : null;

  return (
    <>
      <PageHeader title="Settings" subtitle="Administrative timezone: Asia/Muscat (UTC+4)." />
      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-navy-900">Sample quiz schedule</h2>
          <p className="mt-1 text-sm text-slate-600">The four sample weeks open at midnight (Muscat) on the start date and every 7 days after. {currentStart && <>Current start: <strong>{currentStart}</strong>.</>}</p>
          <form className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => { e.preventDefault(); if (start) void run(() => rescheduleSamples(start), 'Sample quizzes rescheduled.', settings.reload); }}>
            <div className="flex-1"><Field label="Start date" htmlFor="start"><Input id="start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field></div>
            <Button type="submit" disabled={!start}>Reschedule</Button>
          </form>
        </Card>
        <Card>
          <h2 className="font-semibold text-navy-900">Administrators</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {admins.data?.map((a) => (
              <li key={a.user_id} className="flex items-center justify-between gap-2">
                <span>{a.full_name} <span className="text-slate-500">({a.email})</span></span>
                {a.user_id !== user?.id && <Button size="sm" variant="ghost" onClick={() => run(() => revokeAdmin(a.user_id), 'Administrator removed.', admins.reload)}>Remove</Button>}
              </li>
            ))}
          </ul>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => grantAdmin(email), 'Administrator added.', admins.reload); setEmail(''); }}>
            <Input type="email" placeholder="Verified participant's email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email of new administrator" />
            <Button type="submit" variant="secondary" disabled={!email}>Grant</Button>
          </form>
        </Card>
      </div>
      <Card className="mt-6 overflow-x-auto">
        <h2 className="font-semibold text-navy-900">Audit log (latest 100)</h2>
        <table className="mt-3 w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">When</th><th className="py-2 pr-3">Who</th><th className="py-2 pr-3">Action</th><th className="py-2">Details</th></tr></thead>
          <tbody className="divide-y divide-navy-50">
            {logs.data?.map((l) => (
              <tr key={l.id}>
                <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{formatDateTime(l.created_at)}</td>
                <td className="py-2 pr-3">{l.actor_name ?? 'System'}</td>
                <td className="py-2 pr-3 font-mono text-xs">{l.action}</td>
                <td className="max-w-xs truncate py-2 font-mono text-xs text-slate-500" title={JSON.stringify(l.details)}>{JSON.stringify(l.details)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
