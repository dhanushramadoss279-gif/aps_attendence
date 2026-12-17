import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, HardHat, Users, UserCheck, UserX, Clock3, Timer, Activity, ClipboardCheck } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { Badge, Card, EmptyState, ErrorBox, MonthYearPicker, PageHeader, Spinner, StatCard, Table } from '../components/ui';
import { fmtDateTime, fmtMonth, fmtNum, monthIST, fmtPhone } from '../utils/format';

export default function EngineerMonitoring() {
  const nav = useNavigate();
  const [month, setMonth] = useState(monthIST());
  const { data, loading, error, reload } = useFetch('/dashboard/monitoring', { month });
  return (
    <>
      <PageHeader eyebrow="Oversight" title="Site Engineer" highlight="Monitoring" description={`Assigned workers, today’s marking and ${fmtMonth(month)} hours for each engineer`} actions={<MonthYearPicker value={month} onChange={setMonth} />} />
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data ? <Spinner /> : !data?.items.length ? (
        <div className="card"><EmptyState icon={HardHat} title="No site engineers yet" /></div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((e) => (
            <button key={e.engineer._id} onClick={() => nav(`/monitoring/${e.engineer._id}`)} className="card group p-5 text-left transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-navy-900 text-white"><HardHat className="h-5 w-5" /></span>
                  <div>
                    <p className="font-semibold text-navy-900 group-hover:text-brand">{e.engineer.name}</p>
                    <p className="text-xs text-ink-mute">{e.engineer.employeeId}{e.engineer.assignedProjectIds?.length ? ` · ${e.engineer.assignedProjectIds.map((p) => p.projectCode).join(', ')}` : ''}</p>
                  </div>
                </div>
                {!e.engineer.isActive ? <Badge>Inactive</Badge> : e.today.unmarked > 0 ? <Badge tone="amber">{e.today.unmarked} pending</Badge> : e.assignedWorkers ? <Badge tone="green">All marked</Badge> : null}
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-brand-50 py-3"><dt className="text-[11px] text-ink-mute">Assigned</dt><dd className="text-lg font-bold text-navy-900">{e.assignedWorkers}</dd></div>
                <div className="rounded-xl bg-emerald-50 py-3"><dt className="text-[11px] text-ink-mute">Present today</dt><dd className="text-lg font-bold text-emerald-700">{e.today.present + e.today.halfDay}</dd></div>
                <div className="rounded-xl bg-red-50 py-3"><dt className="text-[11px] text-ink-mute">Absent today</dt><dd className="text-lg font-bold text-red-700">{e.today.absent}</dd></div>
              </dl>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <p className="flex items-center gap-2 text-ink-soft"><Clock3 className="h-4 w-4 text-brand" /> {fmtNum(e.month.regularHours)} h work</p>
                <p className="flex items-center gap-2 text-ink-soft"><Timer className="h-4 w-4 text-brand" /> {fmtNum(e.month.overtimeHours)} h OT</p>
                <p className="flex items-center gap-2 text-ink-soft"><ClipboardCheck className="h-4 w-4 text-brand" /> {e.activity.daysMarked} days marked</p>
                <p className="flex items-center gap-2 text-ink-soft"><Activity className="h-4 w-4 text-brand" /> {fmtNum(e.month.attendancePercentage)}% att.</p>
              </div>
              <p className="mt-3 border-t border-line pt-3 text-[11px] text-ink-mute">Last marked: {fmtDateTime(e.activity.lastMarkedAt)}</p>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function EngineerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [month, setMonth] = useState(monthIST());
  const eng = useFetch(`/users/${id}`);
  const mon = useFetch('/dashboard/monitoring', { month });
  const summary = useFetch('/attendance/summary', { month, engineerId: id });
  const stats = mon.data?.items.find((x) => x.engineer._id === id);
  if (eng.loading) return <Spinner />;
  if (eng.error) return <ErrorBox message={eng.error} />;
  const e = eng.data.user;
  return (
    <>
      <Link to="/monitoring" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-brand"><ArrowLeft className="h-3.5 w-3.5" /> All engineers</Link>
      <PageHeader eyebrow={`Site engineer · ${e.employeeId}`} title={e.name} description={[fmtPhone(e.phone), e.assignedProjectIds?.map((p) => p.projectName).join(', ')].filter(Boolean).join(' · ')} actions={<MonthYearPicker value={month} onChange={setMonth} />} />
      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard icon={Users} label="Assigned workers" value={stats.assignedWorkers} />
          <StatCard icon={UserCheck} label="Present today" value={stats.today.present + stats.today.halfDay} hint={`${stats.today.unmarked} not marked`} tone="green" />
          <StatCard icon={UserX} label="Absent today" value={stats.today.absent} tone="red" />
          <StatCard icon={ClipboardCheck} label="Records marked" value={stats.activity.recordsMarked} hint={`${stats.activity.daysMarked} days in ${fmtMonth(month)}`} />
          <StatCard icon={Clock3} label="Monthly working hours" value={`${fmtNum(stats.month.regularHours)} h`} />
          <StatCard icon={Timer} label="Monthly overtime" value={`${fmtNum(stats.month.overtimeHours)} h`} tone="amber" />
          <StatCard icon={Activity} label="Man-days" value={fmtNum(stats.month.workingDays)} />
          <StatCard icon={Activity} label="Attendance" value={`${fmtNum(stats.month.attendancePercentage)}%`} tone="green" />
        </div>
      )}
      <Card title="Assigned workers & attendance" subtitle={`${fmtMonth(month)} · click a worker for full history`} className="mt-6" bodyClass="p-0">
        <ErrorBox message={summary.error} />
        {summary.loading && !summary.data ? <Spinner /> : (
          <Table
            rows={summary.data?.rows || []}
            rowKey={(r) => r.worker._id}
            onRowClick={(r) => nav(`/workers/${r.worker._id}`)}
            empty={<EmptyState icon={Users} title="No workers assigned" />}
            columns={[
              { key: 'w', label: 'Worker', render: (r) => (<div><p className="font-medium text-navy-900">{r.worker.name}</p><p className="text-xs text-ink-mute">{r.worker.employeeId}</p></div>) },
              { key: 'p', label: 'Present', align: 'right', render: (r) => r.summary.presentDays },
              { key: 'h', label: 'Half', align: 'right', render: (r) => r.summary.halfDays },
              { key: 'a', label: 'Absent', align: 'right', render: (r) => r.summary.absentDays },
              { key: 'l', label: 'Leave', align: 'right', render: (r) => r.summary.leaveDays },
              { key: 'rh', label: 'Regular h', align: 'right', render: (r) => fmtNum(r.summary.regularHours) },
              { key: 'oh', label: 'OT h', align: 'right', render: (r) => fmtNum(r.summary.overtimeHours) },
              { key: 'pc', label: 'Att. %', align: 'right', render: (r) => `${fmtNum(r.summary.attendancePercentage)}%` },
            ]}
          />
        )}
      </Card>
    </>
  );
}
