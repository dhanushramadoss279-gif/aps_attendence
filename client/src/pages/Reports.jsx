import { useEffect, useState } from 'react';
import { FileText, FileSpreadsheet, FileDown, FileBarChart2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useFetch from '../hooks/useFetch';
import { downloadFile, errMsg } from '../api/client';
import { Button, Card, EmptyState, ErrorBox, Field, PageHeader, Select, Spinner, Table } from '../components/ui';
import { fmtNum, monthIST, todayIST } from '../utils/format';

const PERIOD = { daily: 'date', monthly: 'month', yearly: 'year', engineer: 'month', project: 'month', worker: 'month', overtime: 'month' };

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const manager = ['owner', 'admin'].includes(user.role);
  const types = useFetch('/reports/types');
  const [type, setType] = useState('monthly');
  const [f, setF] = useState({ date: todayIST(), month: monthIST(), year: monthIST().slice(0, 4), projectId: '', engineerId: '', workerId: '' });
  const [exporting, setExporting] = useState('');
  const projects = useFetch('/projects');
  const engineers = useFetch('/users', { role: 'engineer', limit: 500 }, { skip: !manager });
  const workers = useFetch('/users', { role: 'worker', limit: 500, engineerId: f.engineerId || undefined });

  useEffect(() => {
    if (types.data && !types.data.items.some((t) => t.key === type)) setType(types.data.items[0]?.key);
  }, [types.data, type]);

  const p = PERIOD[type];
  const params = {
    [p]: f[p],
    projectId: f.projectId || undefined,
    engineerId: manager && f.engineerId ? f.engineerId : undefined,
    workerId: f.workerId || undefined,
  };
  const ready = type !== 'worker' || f.workerId;
  const report = useFetch(`/reports/${type}`, params, { skip: !ready });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const years = Array.from({ length: 9 }, (_, i) => String(Number(monthIST().slice(0, 4)) - i));

  const exp = async (format) => {
    setExporting(format);
    try {
      await downloadFile(`/reports/${type}`, { ...params, format });
    } catch (e) {
      toast(errMsg(e, 'Export failed'), 'error');
    } finally {
      setExporting('');
    }
  };

  const r = report.data;
  return (
    <>
      <PageHeader
        eyebrow="Reports & exports"
        title="Attendance"
        highlight="Reports"
        description="Preview any report, then export it as PDF, Excel or CSV with your company name"
        actions={
          <>
            <Button variant="outline" icon={FileText} loading={exporting === 'pdf'} disabled={!ready} onClick={() => exp('pdf')}>PDF</Button>
            <Button variant="outline" icon={FileSpreadsheet} loading={exporting === 'xlsx'} disabled={!ready} onClick={() => exp('xlsx')}>Excel</Button>
            <Button variant="outline" icon={FileDown} loading={exporting === 'csv'} disabled={!ready} onClick={() => exp('csv')}>CSV</Button>
          </>
        }
      />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {types.data?.items.map((t) => (
          <button key={t.key} onClick={() => setType(t.key)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold ring-1 transition ${type === t.key ? 'bg-navy-900 text-white ring-navy-900' : 'bg-white text-ink-soft ring-line hover:ring-brand'}`}>
            {t.label.replace(' Attendance Report', '').replace(' Report', '')}
          </button>
        ))}
      </div>
      <Card className="mb-4" bodyClass="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {p === 'date' && <Field label="Date"><input className="input" type="date" max={todayIST()} value={f.date} onChange={set('date')} /></Field>}
        {p === 'month' && <Field label="Month"><input className="input" type="month" value={f.month} onChange={set('month')} /></Field>}
        {p === 'year' && (
          <Field label="Year"><Select value={f.year} onChange={set('year')}>{years.map((y) => <option key={y}>{y}</option>)}</Select></Field>
        )}
        {type !== 'engineer' && (
          <Field label="Project">
            <Select value={f.projectId} onChange={set('projectId')}>
              <option value="">All projects</option>
              {projects.data?.items.map((x) => <option key={x._id} value={x._id}>{x.projectName}</option>)}
            </Select>
          </Field>
        )}
        {manager && (
          <Field label="Site engineer">
            <Select value={f.engineerId} onChange={(e) => setF({ ...f, engineerId: e.target.value, workerId: '' })}>
              <option value="">All engineers</option>
              {engineers.data?.items.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
            </Select>
          </Field>
        )}
        {type !== 'engineer' && type !== 'project' && (
          <Field label={type === 'worker' ? 'Worker *' : 'Worker'}>
            <Select value={f.workerId} onChange={set('workerId')}>
              <option value="">{type === 'worker' ? 'Select a worker…' : 'All workers'}</option>
              {workers.data?.items.map((x) => <option key={x._id} value={x._id}>{x.name} ({x.employeeId})</option>)}
            </Select>
          </Field>
        )}
      </Card>

      <Card
        title={r?.title || 'Report'}
        subtitle={r ? `${r.companyName} · ${r.period} · ${r.rows.length} row(s)` : undefined}
        bodyClass="p-0"
      >
        {!ready ? (
          <EmptyState icon={FileBarChart2} title="Select a worker" description="Choose a worker above to build the worker-wise report." />
        ) : report.error ? (
          <div className="p-4"><ErrorBox message={report.error} onRetry={report.reload} /></div>
        ) : report.loading && !r ? (
          <Spinner />
        ) : r ? (
          <>
            <Table
              rows={r.rows}
              rowKey={(_, i) => i}
              columns={r.columns.map((c) => ({ key: c.key, label: c.label, align: c.type === 'number' ? 'right' : undefined, render: c.type === 'number' ? (row) => fmtNum(row[c.key]) : undefined }))}
              empty={<EmptyState icon={FileBarChart2} title="No data for this period" />}
            />
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-line bg-brand-50/50 px-5 py-3 text-xs text-navy-900">
              <span>Present <b>{r.totals.presentDays}</b></span>
              <span>Half days <b>{r.totals.halfDays}</b></span>
              <span>Absent <b>{r.totals.absentDays}</b></span>
              <span>Leave <b>{r.totals.leaveDays}</b></span>
              <span>Working days <b>{fmtNum(r.totals.workingDays)}</b></span>
              <span>Regular <b>{fmtNum(r.totals.regularHours)} h</b></span>
              <span>Overtime <b>{fmtNum(r.totals.overtimeHours)} h</b></span>
              <span>Total <b>{fmtNum(r.totals.totalHours)} h</b></span>
            </div>
          </>
        ) : null}
      </Card>
    </>
  );
}
