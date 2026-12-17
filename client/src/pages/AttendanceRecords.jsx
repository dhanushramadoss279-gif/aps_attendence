import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, PencilLine, ClipboardList, Download } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadFile, errMsg } from '../api/client';
import { Badge, Button, Card, EmptyState, ErrorBox, Field, IconButton, PageHeader, Pagination, Select, Spinner, StatusBadge, Table } from '../components/ui';
import CorrectionModal from '../components/CorrectionModal';
import { STATUS, fmtDay, monthIST, todayIST } from '../utils/format';

export default function AttendanceRecords() {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const manager = ['owner', 'admin'].includes(user.role);
  const [mode, setMode] = useState('month');
  const [f, setF] = useState({ month: monthIST(), from: todayIST(), to: todayIST(), projectId: '', engineerId: '', workerId: '', status: '', page: 1 });
  const [correcting, setCorrecting] = useState(null);

  const period = mode === 'month' ? { month: f.month } : { from: f.from, to: f.to };
  const params = { ...period, projectId: f.projectId || undefined, engineerId: f.engineerId || undefined, workerId: f.workerId || undefined, status: f.status || undefined, page: f.page, limit: 50 };
  const { data, loading, error, reload } = useFetch('/attendance', params);
  const projects = useFetch('/projects');
  const engineers = useFetch('/users', { role: 'engineer', limit: 500 }, { skip: !manager });
  const workers = useFetch('/users', { role: 'worker', limit: 500, engineerId: f.engineerId || undefined });
  const settings = useFetch('/settings');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, page: 1 });

  const today = todayIST();
  const windowDays = settings.data?.settings?.engineerEditWindowDays ?? 3;
  const canCorrect = (r) => manager || (Date.parse(today) - Date.parse(r.dateKey)) / 86400000 <= windowDays;

  const exportCsv = async () => {
    try {
      await downloadFile('/reports/daily', { format: 'csv', date: mode === 'range' && f.from === f.to ? f.from : today, projectId: f.projectId || undefined });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Records"
        title="Attendance"
        highlight={manager ? 'Records' : 'History'}
        description={manager ? 'Search, filter and correct attendance for every worker' : 'Attendance history for your assigned workers'}
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={exportCsv}>Today CSV</Button>
            <Button icon={ClipboardCheck} arrow onClick={() => nav('/mark')}>Mark attendance</Button>
          </>
        }
      />
      <Card className="mb-4" bodyClass="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Field label="Period">
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="month">Month</option>
            <option value="range">Date range</option>
          </Select>
        </Field>
        {mode === 'month' ? (
          <Field label="Month"><input className="input" type="month" value={f.month} onChange={set('month')} /></Field>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Field label="From"><input className="input !px-2" type="date" value={f.from} max={f.to} onChange={set('from')} /></Field>
            <Field label="To"><input className="input !px-2" type="date" value={f.to} min={f.from} onChange={set('to')} /></Field>
          </div>
        )}
        <Field label="Project">
          <Select value={f.projectId} onChange={set('projectId')}>
            <option value="">All projects</option>
            {projects.data?.items.map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
          </Select>
        </Field>
        {manager && (
          <Field label="Site engineer">
            <Select value={f.engineerId} onChange={(e) => setF({ ...f, engineerId: e.target.value, workerId: '', page: 1 })}>
              <option value="">All engineers</option>
              {engineers.data?.items.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Worker">
          <Select value={f.workerId} onChange={set('workerId')}>
            <option value="">All workers</option>
            {workers.data?.items.map((w) => <option key={w._id} value={w._id}>{w.name} ({w.employeeId})</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            <option value="">All statuses</option>
            {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </Select>
        </Field>
      </Card>
      <Card bodyClass="p-0">
        {error && <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div>}
        {loading && !data ? (
          <Spinner />
        ) : (
          <Table
            rows={data?.items || []}
            empty={<EmptyState icon={ClipboardList} title="No attendance found" description="Try another period or filter." />}
            columns={[
              { key: 'date', label: 'Date', render: (r) => <span className="font-medium">{fmtDay(r.dateKey)}</span> },
              { key: 'worker', label: 'Worker', render: (r) => (<button className="text-left" onClick={() => nav(`/workers/${r.workerId?._id}`)}><p className="font-medium text-navy-900 hover:text-brand">{r.workerId?.name}</p><p className="text-xs text-ink-mute">{r.workerId?.employeeId}</p></button>) },
              { key: 'project', label: 'Project', render: (r) => r.projectId?.projectName },
              { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'time', label: 'In / Out', render: (r) => (r.checkIn ? `${r.checkIn} – ${r.checkOut || '…'}` : '—') },
              { key: 'regularHours', label: 'Hours', align: 'right' },
              { key: 'overtimeHours', label: 'OT', align: 'right', render: (r) => (r.overtimeHours ? <b className="text-amber-700">{r.overtimeHours}</b> : 0) },
              { key: 'markedBy', label: 'Marked by', render: (r) => (<div className="text-xs"><p>{r.markedBy?.name}</p>{r.editCount > 0 && <Badge tone="amber">Edited ×{r.editCount}</Badge>}</div>) },
              { key: 'remarks', label: 'Remarks', render: (r) => <span className="block max-w-[180px] truncate text-xs text-ink-soft">{r.remarks || '—'}</span> },
              { key: 'a', label: '', render: (r) => canCorrect(r) && <IconButton icon={PencilLine} label="Correct" onClick={() => setCorrecting(r)} /> },
            ]}
          />
        )}
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setF({ ...f, page })} />
      </Card>
      {correcting && (
        <CorrectionModal
          record={correcting}
          settings={settings.data?.settings}
          projects={projects.data?.items || []}
          onClose={() => setCorrecting(null)}
          onSaved={() => {
            setCorrecting(null);
            reload();
          }}
        />
      )}
    </>
  );
}
