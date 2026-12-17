import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HardHat, Users, Building2, UserCheck, UserX, Timer, Clock3, Percent, ShieldCheck, ClipboardCheck, CalendarDays,
  Briefcase, MapPin, Phone, AlertCircle, CalendarCheck2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useFetch from '../hooks/useFetch';
import { Button, Card, ErrorBox, MonthYearPicker, PageHeader, Spinner, StatCard, StatusBadge, Table, EmptyState } from '../components/ui';
import { DailyTrendChart, HoursTrendChart, MonthlyBars, StatusPie } from '../components/Charts';
import { fmtDay, fmtMonth, fmtNum, monthIST, fmtPhone } from '../utils/format';

export default function Dashboard() {
  const { user } = useAuth();
  if (user.role === 'owner') return <ManagerDashboard owner />;
  if (user.role === 'admin') return <ManagerDashboard />;
  if (user.role === 'engineer') return <EngineerDashboard />;
  return <WorkerDashboard />;
}

function TodayStrip({ t, onMark }) {
  return (
    <div className="card mb-6 flex flex-col gap-4 bg-gradient-to-r from-navy-900 to-navy-700 p-5 text-white sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-300">Today</p>
        <p className="mt-1 text-lg font-semibold text-white">
          {t.marked} marked · <span className="text-brand-300">{t.unmarked} pending</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-white/10 px-3 py-1">Present {t.present}</span>
        <span className="rounded-full bg-white/10 px-3 py-1">Half day {t.halfDay}</span>
        <span className="rounded-full bg-white/10 px-3 py-1">Absent {t.absent}</span>
        <span className="rounded-full bg-white/10 px-3 py-1">Leave {t.leave}</span>
      </div>
      {onMark && (
        <Button variant="white" arrow onClick={onMark} icon={ClipboardCheck}>
          Mark attendance
        </Button>
      )}
    </div>
  );
}

function ManagerDashboard({ owner = false }) {
  const [month, setMonth] = useState(monthIST());
  const nav = useNavigate();
  const { data: d, loading, error, reload } = useFetch(owner ? '/dashboard/owner' : '/dashboard/admin', { month });

  return (
    <>
      <PageHeader
        eyebrow={owner ? 'Owner dashboard' : 'Admin dashboard'}
        title="Company"
        highlight="Overview"
        description={`Live figures calculated from attendance records · ${fmtMonth(month)}`}
        actions={<MonthYearPicker value={month} onChange={setMonth} />}
      />
      <ErrorBox message={error} onRetry={reload} />
      {loading && !d ? (
        <Spinner />
      ) : d ? (
        <>
          <TodayStrip t={d.todayStats} onMark={() => nav('/mark')} />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {owner && <StatCard icon={ShieldCheck} label="Active admins" value={d.counts.admins} tone="navy" />}
            <StatCard icon={HardHat} label="Site engineers" value={d.counts.engineers} />
            <StatCard icon={Users} label="Active workers" value={d.counts.workers} />
            <StatCard icon={Building2} label="Active projects" value={d.counts.activeProjects} tone="violet" />
            <StatCard icon={UserCheck} label="Present today" value={d.todayStats.present + d.todayStats.halfDay} hint={`${d.todayStats.halfDay} half day`} tone="green" />
            <StatCard icon={UserX} label="Absent today" value={d.todayStats.absent} hint={`${d.todayStats.leave} on leave`} tone="red" />
            <StatCard icon={Timer} label="Overtime today" value={`${fmtNum(d.todayStats.overtimeHours)} h`} tone="amber" />
            <StatCard icon={Clock3} label="Monthly working hours" value={`${fmtNum(d.monthStats.regularHours)} h`} hint={`+ ${fmtNum(d.monthStats.overtimeHours)} h overtime`} />
            <StatCard icon={Percent} label="Monthly attendance" value={`${fmtNum(d.monthStats.attendancePercentage)}%`} hint={`${fmtNum(d.monthStats.workingDays)} working days`} tone="green" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card title="Daily attendance" subtitle={fmtMonth(month)} className="xl:col-span-2">
              <DailyTrendChart data={d.dailyTrend} />
            </Card>
            <Card title="Status breakdown" subtitle="This month">
              <StatusPie data={d.statusBreakdown} />
            </Card>
          </div>
          <Card title="Regular vs overtime hours" subtitle="Per day" className="mt-6">
            <HoursTrendChart data={d.dailyTrend} />
          </Card>

          {owner && (
            <>
              <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard icon={CalendarCheck2} label="Company working days (all time)" value={fmtNum(d.companyAllTime.workingDays)} />
                <StatCard icon={Clock3} label="Company working hours (all time)" value={`${fmtNum(d.companyAllTime.regularHours)} h`} />
                <StatCard icon={Timer} label="Company overtime (all time)" value={`${fmtNum(d.companyAllTime.overtimeHours)} h`} tone="amber" />
                <StatCard icon={Percent} label={`Attendance ${month.slice(0, 4)}`} value={`${fmtNum(d.yearStats.attendancePercentage)}%`} tone="green" />
              </div>
              <Card title="Monthly attendance analytics" subtitle={`Year ${month.slice(0, 4)}`} className="mt-6">
                <MonthlyBars data={d.monthlyAnalytics} />
              </Card>
              <div className="mt-6 grid gap-6 xl:grid-cols-2">
                <Card title="Engineer performance" subtitle={fmtMonth(month)} bodyClass="p-0" action={<Link to="/monitoring" className="text-xs font-semibold text-brand">View all</Link>}>
                  <Table
                    rows={d.engineerPerformance}
                    onRowClick={(r) => nav(`/monitoring/${r._id}`)}
                    empty={<EmptyState icon={HardHat} title="No engineers yet" />}
                    columns={[
                      { key: 'name', label: 'Engineer', render: (r) => <span className="font-medium text-navy-900">{r.name}</span> },
                      { key: 'assignedWorkers', label: 'Workers', align: 'right' },
                      { key: 'presentToday', label: 'Present', align: 'right' },
                      { key: 'unmarkedToday', label: 'Pending', align: 'right', render: (r) => <span className={r.unmarkedToday ? 'font-semibold text-amber-600' : ''}>{r.unmarkedToday}</span> },
                      { key: 'regularHours', label: 'Hours', align: 'right', render: (r) => fmtNum(r.regularHours) },
                      { key: 'overtimeHours', label: 'OT', align: 'right', render: (r) => fmtNum(r.overtimeHours) },
                      { key: 'attendancePercentage', label: 'Att. %', align: 'right', render: (r) => `${fmtNum(r.attendancePercentage)}%` },
                    ]}
                  />
                </Card>
                <Card title="Project-wise attendance" subtitle={fmtMonth(month)} bodyClass="p-0">
                  <Table
                    rows={d.projectWise}
                    rowKey={(r) => r.project._id}
                    empty={<EmptyState icon={Building2} title="No projects yet" />}
                    columns={[
                      { key: 'p', label: 'Project', render: (r) => (<div><p className="font-medium text-navy-900">{r.project.projectName}</p><p className="text-xs text-ink-mute">{r.project.projectCode}</p></div>) },
                      { key: 'workingDays', label: 'Man-days', align: 'right', render: (r) => fmtNum(r.workingDays) },
                      { key: 'regularHours', label: 'Hours', align: 'right', render: (r) => fmtNum(r.regularHours) },
                      { key: 'overtimeHours', label: 'OT', align: 'right', render: (r) => fmtNum(r.overtimeHours) },
                      { key: 'attendancePercentage', label: 'Att. %', align: 'right', render: (r) => `${fmtNum(r.attendancePercentage)}%` },
                    ]}
                  />
                </Card>
              </div>
            </>
          )}
        </>
      ) : null}
    </>
  );
}

function EngineerDashboard() {
  const nav = useNavigate();
  const [month, setMonth] = useState(monthIST());
  const { data: d, loading, error, reload } = useFetch('/dashboard/engineer', { month });
  return (
    <>
      <PageHeader eyebrow="Site engineer" title="My Site" highlight="Today" description="Your assigned workers and their attendance" actions={<MonthYearPicker value={month} onChange={setMonth} />} />
      <ErrorBox message={error} onRetry={reload} />
      {loading && !d ? (
        <Spinner />
      ) : d ? (
        <>
          {d.todayStats.unmarked > 0 && (
            <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertCircle className="h-4 w-4" /> {d.todayStats.unmarked} worker(s) still need attendance marked today.
            </div>
          )}
          <TodayStrip t={d.todayStats} onMark={() => nav('/mark')} />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={Users} label="Assigned workers" value={d.counts.assignedWorkers} />
            <StatCard icon={UserCheck} label="Present today" value={d.todayStats.present + d.todayStats.halfDay} tone="green" />
            <StatCard icon={UserX} label="Absent today" value={d.todayStats.absent} tone="red" />
            <StatCard icon={Timer} label="Overtime today" value={`${fmtNum(d.todayStats.overtimeHours)} h`} tone="amber" />
            <StatCard icon={Clock3} label="Month regular hours" value={`${fmtNum(d.monthStats.regularHours)} h`} />
            <StatCard icon={Timer} label="Month overtime" value={`${fmtNum(d.monthStats.overtimeHours)} h`} tone="amber" />
            <StatCard icon={CalendarDays} label="Month man-days" value={fmtNum(d.monthStats.workingDays)} />
            <StatCard icon={Percent} label="Attendance" value={`${fmtNum(d.monthStats.attendancePercentage)}%`} tone="green" />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card title="Daily attendance" subtitle={fmtMonth(month)} className="xl:col-span-2">
              <DailyTrendChart data={d.dailyTrend} />
            </Card>
            <Card title="Status breakdown" subtitle={fmtMonth(month)}>
              <StatusPie data={d.statusBreakdown} />
            </Card>
          </div>
        </>
      ) : null}
    </>
  );
}

function WorkerDashboard() {
  const { data: d, loading, error, reload } = useFetch('/dashboard/worker');
  if (loading && !d) return <Spinner />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  const p = d.profile;
  return (
    <>
      <PageHeader eyebrow="My dashboard" title="Hello," highlight={p.name.split(' ')[0]} description={`Attendance for ${fmtMonth(d.month)}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-1">
          <div className="bg-navy-900 bg-blueprint bg-[size:24px_24px] px-5 py-6 text-white">
            <p className="text-xs uppercase tracking-[0.18em] text-brand-300">Worker</p>
            <p className="mt-1 text-xl font-bold">{p.name}</p>
            <p className="text-sm text-blue-100/80">ID {p.employeeId}{p.designation ? ` · ${p.designation}` : ''}</p>
          </div>
          <dl className="space-y-3 p-5 text-sm">
            <div className="flex items-start gap-3"><span className="chip-icon h-9 w-9"><HardHat className="h-4 w-4" /></span><div><dt className="text-xs text-ink-mute">Site engineer</dt><dd className="font-medium">{p.assignedEngineerId?.name || 'Not assigned'}</dd>{p.assignedEngineerId?.phone && <dd className="flex items-center gap-1 text-xs text-ink-soft"><Phone className="h-3 w-3" />{fmtPhone(p.assignedEngineerId.phone)}</dd>}</div></div>
            <div className="flex items-start gap-3"><span className="chip-icon h-9 w-9"><Briefcase className="h-4 w-4" /></span><div><dt className="text-xs text-ink-mute">Project</dt><dd className="font-medium">{p.assignedProjectIds?.map((x) => x.projectName).join(', ') || 'Not assigned'}</dd>{p.assignedProjectIds?.[0]?.siteAddress && <dd className="flex items-center gap-1 text-xs text-ink-soft"><MapPin className="h-3 w-3" />{p.assignedProjectIds[0].siteAddress}</dd>}</div></div>
            <div className="flex items-start gap-3"><span className="chip-icon h-9 w-9"><CalendarCheck2 className="h-4 w-4" /></span><div><dt className="text-xs text-ink-mute">Today’s attendance</dt><dd className="mt-0.5">{d.todayRecord ? <StatusBadge status={d.todayRecord.status} /> : <span className="text-ink-mute">Not marked yet</span>}</dd></div></div>
          </dl>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <StatCard icon={CalendarDays} label="Working days this month" value={fmtNum(d.monthStats.workingDays)} hint={`${d.monthStats.presentDays} present · ${d.monthStats.halfDays} half`} />
          <StatCard icon={Clock3} label="Working hours" value={`${fmtNum(d.monthStats.regularHours)} h`} />
          <StatCard icon={Timer} label="Overtime hours" value={`${fmtNum(d.monthStats.overtimeHours)} h`} tone="amber" />
          <StatCard icon={UserX} label="Absent / Leave" value={`${d.monthStats.absentDays} / ${d.monthStats.leaveDays}`} tone="red" />
        </div>
      </div>
      <Card title="Recent attendance" className="mt-6" bodyClass="p-0" action={<Link to="/my-attendance" className="text-xs font-semibold text-brand">Open calendar</Link>}>
        <Table
          rows={d.recent}
          empty={<EmptyState icon={CalendarDays} title="No attendance this month yet" />}
          columns={[
            { key: 'dateKey', label: 'Date', render: (r) => fmtDay(r.dateKey) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'regularHours', label: 'Hours', align: 'right' },
            { key: 'overtimeHours', label: 'OT', align: 'right' },
            { key: 'project', label: 'Site', render: (r) => r.projectId?.projectName },
          ]}
        />
      </Card>
    </>
  );
}
