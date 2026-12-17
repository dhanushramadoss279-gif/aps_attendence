import { useState } from 'react';
import { CalendarDays, Clock3, Timer, UserX, Percent } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import AttendanceCalendar from './AttendanceCalendar';
import { Card, ErrorBox, Modal, MonthYearPicker, Select, Spinner, StatCard, StatusBadge, Table, EmptyState } from './ui';
import { MonthlyBars } from './Charts';
import { fmtDay, fmtMonth, fmtNum, monthIST, todayIST, MONTHS } from '../utils/format';

export function SummaryCards({ s }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <StatCard icon={CalendarDays} label="Working days" value={fmtNum(s.workingDays)} hint={`${s.presentDays} present · ${s.halfDays} half`} />
      <StatCard icon={Clock3} label="Regular hours" value={`${fmtNum(s.regularHours)} h`} />
      <StatCard icon={Timer} label="Overtime hours" value={`${fmtNum(s.overtimeHours)} h`} tone="amber" />
      <StatCard icon={UserX} label="Absent / Leave" value={`${s.absentDays} / ${s.leaveDays}`} tone="red" />
      <StatCard icon={Percent} label="Attendance" value={`${fmtNum(s.attendancePercentage)}%`} hint={`Total ${fmtNum(s.totalHours)} h incl. OT`} tone="green" />
    </div>
  );
}

function DayModal({ record, onClose }) {
  if (!record) return null;
  return (
    <Modal open onClose={onClose} size="sm" title={fmtDay(record.dateKey)} subtitle={record.projectId?.projectName}>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <dt className="text-ink-mute">Status</dt><dd><StatusBadge status={record.status} /></dd>
        <dt className="text-ink-mute">Check-in / out</dt><dd>{record.checkIn || '—'} / {record.checkOut || '—'}</dd>
        <dt className="text-ink-mute">Regular hours</dt><dd className="font-semibold">{record.regularHours}</dd>
        <dt className="text-ink-mute">Overtime hours</dt><dd className="font-semibold">{record.overtimeHours}</dd>
        <dt className="text-ink-mute">Marked by</dt><dd>{record.markedBy?.name || '—'}</dd>
        <dt className="text-ink-mute">Remarks</dt><dd>{record.remarks || '—'}</dd>
      </dl>
    </Modal>
  );
}

/** Calendar + summary for one worker and one month */
export function WorkerMonthView({ workerId, initialMonth }) {
  const [month, setMonth] = useState(initialMonth || monthIST());
  const [day, setDay] = useState(null);
  const { data, loading, error, reload } = useFetch('/attendance/calendar', { month, workerId });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg">{fmtMonth(month)}</h2>
        <MonthYearPicker value={month} onChange={setMonth} />
      </div>
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data ? <Spinner /> : data && (
        <>
          <SummaryCards s={data.summary} />
          <div className="grid gap-6 xl:grid-cols-5">
            <Card title="Attendance calendar" className="xl:col-span-3">
              <AttendanceCalendar month={month} records={data.records} today={todayIST()} onDayClick={setDay} />
            </Card>
            <Card title="Daily records" bodyClass="p-0" className="xl:col-span-2">
              <Table
                rows={[...data.records].reverse()}
                onRowClick={setDay}
                empty={<EmptyState icon={CalendarDays} title="No records this month" />}
                columns={[
                  { key: 'd', label: 'Date', render: (r) => fmtDay(r.dateKey) },
                  { key: 's', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
                  { key: 'regularHours', label: 'Hrs', align: 'right' },
                  { key: 'overtimeHours', label: 'OT', align: 'right' },
                ]}
              />
            </Card>
          </div>
        </>
      )}
      <DayModal record={day} onClose={() => setDay(null)} />
    </div>
  );
}

/** 12-month history for a worker (or everything in scope when workerId is empty) */
export function YearHistory({ workerId, projectId, engineerId, onPickMonth }) {
  const thisYear = Number(monthIST().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const { data, loading, error, reload } = useFetch('/attendance/monthly-history', { year, workerId, projectId: projectId || undefined, engineerId: engineerId || undefined });
  const years = Array.from({ length: 9 }, (_, i) => thisYear - i);
  return (
    <Card
      title="Monthly attendance history"
      subtitle="Each month is calculated independently and kept permanently"
      action={
        <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" aria-label="Year">
          {years.map((y) => <option key={y}>{y}</option>)}
        </Select>
      }
      bodyClass="p-0"
    >
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data ? <Spinner /> : data && (
        <>
          <div className="p-5"><MonthlyBars data={data.months.map((m, i) => ({ label: MONTHS[i].slice(0, 3), ...m.summary }))} /></div>
          <Table
            rows={data.months}
            rowKey={(r) => r.month}
            onRowClick={onPickMonth ? (r) => !r.isFuture && onPickMonth(r.month) : undefined}
            columns={[
              { key: 'm', label: 'Month', render: (r) => <span className={`font-medium ${r.isFuture ? 'text-ink-mute' : 'text-navy-900'}`}>{fmtMonth(r.month)}</span> },
              { key: 'p', label: 'Present', align: 'right', render: (r) => r.summary.presentDays },
              { key: 'h', label: 'Half', align: 'right', render: (r) => r.summary.halfDays },
              { key: 'a', label: 'Absent', align: 'right', render: (r) => r.summary.absentDays },
              { key: 'l', label: 'Leave', align: 'right', render: (r) => r.summary.leaveDays },
              { key: 'w', label: 'Working days', align: 'right', render: (r) => <b>{fmtNum(r.summary.workingDays)}</b> },
              { key: 'r', label: 'Regular h', align: 'right', render: (r) => fmtNum(r.summary.regularHours) },
              { key: 'o', label: 'OT h', align: 'right', render: (r) => fmtNum(r.summary.overtimeHours) },
              { key: 't', label: 'Total h', align: 'right', render: (r) => fmtNum(r.summary.totalHours) },
            ]}
          />
          <div className="border-t border-line bg-brand-50/50 px-5 py-3 text-sm text-navy-900">
            <b>{year} total:</b> {fmtNum(data.totals.workingDays)} working days · {fmtNum(data.totals.regularHours)} regular h · {fmtNum(data.totals.overtimeHours)} OT h
          </div>
        </>
      )}
    </Card>
  );
}
