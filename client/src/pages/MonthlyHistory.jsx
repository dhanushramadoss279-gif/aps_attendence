import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useFetch from '../hooks/useFetch';
import { downloadFile, errMsg } from '../api/client';
import { Button, Card, EmptyState, ErrorBox, MonthYearPicker, PageHeader, Select, Spinner, Table } from '../components/ui';
import { SummaryCards, WorkerMonthView, YearHistory } from '../components/WorkerViews';
import { fmtMonth, fmtNum, monthIST } from '../utils/format';

export default function MonthlyHistory() {
  const { user } = useAuth();
  if (user.role === 'worker') return <WorkerMonthly user={user} />;
  return <TeamMonthly />;
}

function WorkerMonthly({ user }) {
  const [month, setMonth] = useState(null);
  return (
    <>
      <PageHeader eyebrow="History" title="Monthly" highlight="History" description="Select a month to see its calendar. Previous months are never reset." />
      {month && <div className="mb-6"><WorkerMonthView key={month} workerId={user._id} initialMonth={month} /></div>}
      <YearHistory workerId={user._id} onPickMonth={(m) => { setMonth(m); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
    </>
  );
}

function TeamMonthly() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const manager = ['owner', 'admin'].includes(user.role);
  const [month, setMonth] = useState(monthIST());
  const [projectId, setProjectId] = useState('');
  const [engineerId, setEngineerId] = useState('');
  const params = { month, projectId: projectId || undefined, engineerId: engineerId || undefined };
  const { data, loading, error, reload } = useFetch('/attendance/summary', params);
  const projects = useFetch('/projects');
  const engineers = useFetch('/users', { role: 'engineer', limit: 500 }, { skip: !manager });

  const exp = async (format) => {
    try {
      await downloadFile('/reports/monthly', { ...params, format });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Month by month"
        title="Monthly"
        highlight={manager ? 'History' : 'Reports'}
        description={`Totals for ${fmtMonth(month)}, calculated from the stored daily records`}
        actions={
          <>
            <Button variant="outline" size="sm" icon={Download} onClick={() => exp('pdf')}>PDF</Button>
            <Button variant="outline" size="sm" icon={Download} onClick={() => exp('xlsx')}>Excel</Button>
            <Button variant="outline" size="sm" icon={Download} onClick={() => exp('csv')}>CSV</Button>
          </>
        }
      />
      <Card className="mb-6" bodyClass="flex flex-wrap items-end gap-3 p-4">
        <MonthYearPicker value={month} onChange={setMonth} />
        <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-52" aria-label="Project">
          <option value="">All projects</option>
          {projects.data?.items.map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
        </Select>
        {manager && (
          <Select value={engineerId} onChange={(e) => setEngineerId(e.target.value)} className="w-52" aria-label="Engineer">
            <option value="">All engineers</option>
            {engineers.data?.items.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}
          </Select>
        )}
      </Card>
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data ? <Spinner /> : data && (
        <>
          <SummaryCards s={data.totals} />
          <Card title="Worker-wise summary" subtitle={fmtMonth(month)} className="mt-6" bodyClass="p-0">
            <Table
              rows={data.rows}
              rowKey={(r) => r.worker._id}
              onRowClick={(r) => nav(`/workers/${r.worker._id}`)}
              empty={<EmptyState icon={Users} title="No workers in this view" />}
              columns={[
                { key: 'w', label: 'Worker', render: (r) => (<div><p className="font-medium text-navy-900">{r.worker.name}</p><p className="text-xs text-ink-mute">{r.worker.employeeId}{r.worker.designation ? ` · ${r.worker.designation}` : ''}</p></div>) },
                ...(manager ? [{ key: 'e', label: 'Engineer', render: (r) => r.worker.engineer || '—' }] : []),
                { key: 'p', label: 'Present', align: 'right', render: (r) => r.summary.presentDays },
                { key: 'h', label: 'Half', align: 'right', render: (r) => r.summary.halfDays },
                { key: 'a', label: 'Absent', align: 'right', render: (r) => r.summary.absentDays },
                { key: 'l', label: 'Leave', align: 'right', render: (r) => r.summary.leaveDays },
                { key: 'wd', label: 'Working days', align: 'right', render: (r) => <b>{fmtNum(r.summary.workingDays)}</b> },
                { key: 'rh', label: 'Regular h', align: 'right', render: (r) => fmtNum(r.summary.regularHours) },
                { key: 'oh', label: 'OT h', align: 'right', render: (r) => fmtNum(r.summary.overtimeHours) },
                { key: 'th', label: 'Total h', align: 'right', render: (r) => fmtNum(r.summary.totalHours) },
                { key: 'pc', label: 'Att. %', align: 'right', render: (r) => `${fmtNum(r.summary.attendancePercentage)}%` },
              ]}
            />
          </Card>
          <div className="mt-6"><YearHistory projectId={projectId} engineerId={engineerId} onPickMonth={setMonth} /></div>
        </>
      )}
    </>
  );
}
