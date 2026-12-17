import { useEffect, useState } from 'react';
import { Save, ScrollText } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, EmptyState, ErrorBox, Field, PageHeader, Pagination, Select, Spinner, Table } from '../components/ui';
import { fmtDateTime } from '../utils/format';

const ACTIONS = ['ATTENDANCE_CREATE', 'ATTENDANCE_UPDATE', 'ATTENDANCE_DELETE', 'USER_CREATE', 'USER_UPDATE', 'USER_DELETE', 'WORKER_TRANSFER', 'PASSWORD_ADMIN_RESET', 'PASSWORD_RESET', 'PASSWORD_RESET_OTP_REQUEST', 'PASSWORD_RESET_OTP', 'PASSWORD_CHANGE', 'PROJECT_CREATE', 'PROJECT_UPDATE', 'PROJECT_DELETE', 'SETTINGS_UPDATE', 'REPORT_EXPORT', 'OWNER_SETUP'];

export default function SettingsPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch('/settings');
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [log, setLog] = useState({ action: '', page: 1 });
  const logs = useFetch('/settings/audit-logs', { action: log.action || undefined, page: log.page, limit: 25 });

  useEffect(() => {
    if (data) setF(data.settings);
  }, [data]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const { companyName, companyAddress, standardHours, halfDayCredit, halfDayMaxHours, maxOvertimeHours, engineerEditWindowDays } = f;
      await api.patch('/settings', { companyName, companyAddress, standardHours, halfDayCredit, halfDayMaxHours, maxOvertimeHours, engineerEditWindowDays });
      toast('Settings saved');
      reload();
      logs.reload();
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHeader eyebrow="Configuration" title="Company" highlight="Settings" description="Working-hour rules apply to new entries and to every calculation" />
      <ErrorBox message={error} onRetry={reload} />
      {loading || !f ? <Spinner /> : (
        <Card title="Company & attendance rules">
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-3"><ErrorBox message={formError} /></div>
            <Field label="Company name (shown on reports)"><input className="input" value={f.companyName} onChange={set('companyName')} required /></Field>
            <Field label="Company address" className="lg:col-span-2"><input className="input" value={f.companyAddress || ''} onChange={set('companyAddress')} /></Field>
            <Field label="Standard regular hours per day" hint="Extra time must be entered as overtime"><input className="input" type="number" step="0.5" min="1" max="16" value={f.standardHours} onChange={set('standardHours')} /></Field>
            <Field label="Half-day credit" hint="0.5 = a half day counts as half a working day"><input className="input" type="number" step="0.05" min="0" max="1" value={f.halfDayCredit} onChange={set('halfDayCredit')} /></Field>
            <Field label="Max regular hours on a half day"><input className="input" type="number" step="0.5" min="0" max="16" value={f.halfDayMaxHours} onChange={set('halfDayMaxHours')} /></Field>
            <Field label="Max overtime hours per day"><input className="input" type="number" step="0.5" min="0" max="16" value={f.maxOvertimeHours} onChange={set('maxOvertimeHours')} /></Field>
            <Field label="Engineer correction window (days)" hint="After this, only admins/owner can correct"><input className="input" type="number" min="0" max="31" value={f.engineerEditWindowDays} onChange={set('engineerEditWindowDays')} /></Field>
            <div className="flex items-end"><Button type="submit" icon={Save} loading={saving}>Save settings</Button></div>
          </form>
        </Card>
      )}

      <Card
        title="Audit log"
        subtitle="Append-only history of every change"
        className="mt-6"
        bodyClass="p-0"
        action={
          <Select value={log.action} onChange={(e) => setLog({ action: e.target.value, page: 1 })} className="w-60" aria-label="Action filter">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a.replaceAll('_', ' ').toLowerCase()}</option>)}
          </Select>
        }
      >
        <ErrorBox message={logs.error} />
        {logs.loading && !logs.data ? <Spinner /> : (
          <Table
            rows={logs.data?.items || []}
            empty={<EmptyState icon={ScrollText} title="No audit entries" />}
            columns={[
              { key: 't', label: 'When', render: (r) => <span className="text-xs">{fmtDateTime(r.timestamp)}</span> },
              { key: 'u', label: 'User', render: (r) => (r.userId ? <span>{r.userId.name} <span className="text-xs text-ink-mute">({r.userId.role})</span></span> : '—') },
              { key: 'a', label: 'Action', render: (r) => <Badge tone={r.action.includes('DELETE') ? 'red' : r.action.includes('UPDATE') ? 'amber' : 'blue'}>{r.action.replaceAll('_', ' ')}</Badge> },
              { key: 'r', label: 'Reason', render: (r) => <span className="text-xs text-ink-soft">{r.reason || '—'}</span> },
              {
                key: 'c',
                label: 'Changes',
                render: (r) => {
                  if (r.oldValues && r.newValues) {
                    const diff = Object.keys(r.newValues).filter((k) => JSON.stringify(r.oldValues[k]) !== JSON.stringify(r.newValues[k]));
                    return <span className="block max-w-md whitespace-normal text-xs text-ink-soft">{diff.map((k) => `${k}: ${JSON.stringify(r.oldValues[k])} → ${JSON.stringify(r.newValues[k])}`).join(' · ') || '—'}</span>;
                  }
                  const v = r.newValues || r.oldValues;
                  return <span className="block max-w-md truncate text-xs text-ink-soft">{v ? JSON.stringify(v) : '—'}</span>;
                },
              },
            ]}
          />
        )}
        <Pagination page={logs.data?.page} pages={logs.data?.pages} total={logs.data?.total} onPage={(page) => setLog({ ...log, page })} />
      </Card>
    </>
  );
}
