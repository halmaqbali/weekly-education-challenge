import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync } from '../hooks/useAsync';
import { deleteMyAccount, exportMyData, getDashboard, updateProfile } from '../services/participant';
import { fullNameSchema } from '../lib/validation';
import { toAppError } from '../lib/errors';
import { downloadFile } from '../lib/csv';
import { Container } from '../components/layout/Layout';
import { Alert, Button, Card, Field, Input, LoadingBlock, PageHeader } from '../components/ui/primitives';
import { translate, useI18n } from '../i18n';

export function AccountPage() {
  const navigate = useNavigate();
  const { data, loading, error } = useAsync(getDashboard);
  const [name, setName] = useState('');
  const [notify, setNotify] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (data) { setName(data.profile.full_name); setNotify(data.profile.notifications_opt_in); }
  }, [data]);

  if (loading) return <LoadingBlock />;
  if (error || !data) return <Container><Alert tone="red">{error?.message}</Alert></Container>;

  async function save() {
    setMsg(null);
    const parsed = fullNameSchema.safeParse(name);
    if (!parsed.success) { setMsg({ tone: 'red', text: translate(parsed.error.issues[0]?.message ?? 'Invalid name') }); return; }
    setBusy(true);
    try {
      await updateProfile({ fullName: parsed.data, notificationsOptIn: notify });
      setMsg({ tone: 'green', text: t('Your details were saved.') });
    } catch (err) {
      setMsg({ tone: 'red', text: toAppError(err).message });
    } finally { setBusy(false); }
  }

  async function exportData() {
    const json = await exportMyData();
    downloadFile('my-weekly-challenge-data.json', JSON.stringify(json, null, 2), 'application/json');
  }

  async function remove() {
    setDeleteError(null);
    setBusy(true);
    try {
      await deleteMyAccount(confirmText);
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError(toAppError(err).message);
    } finally { setBusy(false); }
  }

  return (
    <Container className="max-w-2xl space-y-6">
      <PageHeader title={t('Account settings')} subtitle={<span dir="ltr">{data.profile.email}</span>} />
      <Card>
        <h2 className="font-semibold text-navy-900">{t('Your details')}</h2>
        <div className="mt-4 space-y-4">
          <Field label={t('Full name')} htmlFor="name"><Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
            <span>{t('Email me when a new weekly challenge opens (optional, you can withdraw consent at any time).')}</span>
          </label>
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <Button onClick={save} loading={busy}>{t('Save changes')}</Button>
        </div>
      </Card>
      <Card>
        <h2 className="font-semibold text-navy-900">{t('Your data')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('Download a copy of everything we store about you.')}</p>
        <Button variant="secondary" className="mt-4" onClick={exportData}>{t('Download my data (JSON)')}</Button>
      </Card>
      <Card className="ring-red-200">
        <h2 className="font-semibold text-red-700">{t('Delete my account')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('This permanently deletes your account, profile, quiz attempts, answers and badges. It cannot be undone.')}</p>
        <div className="mt-4 space-y-3">
          <Field label={t('Type "DELETE" to confirm')} htmlFor="confirm"><Input id="confirm" dir="ltr" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></Field>
          {deleteError && <Alert tone="red">{deleteError}</Alert>}
          <Button variant="danger" onClick={remove} disabled={confirmText !== 'DELETE'} loading={busy}>{t('Permanently delete my account')}</Button>
        </div>
      </Card>
    </Container>
  );
}
