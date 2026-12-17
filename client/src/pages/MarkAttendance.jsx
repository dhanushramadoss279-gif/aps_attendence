import { useEffect, useMemo, useState } from 'react';
import { CheckCheck, Eraser, Save, Search, Users, Lock, PencilLine, CalendarDays } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, EmptyState, ErrorBox, Field, PageHeader, Select, Spinner, StatusBadge } from '../components/ui';
import CorrectionModal from '../components/CorrectionModal';
import { STATUS, STATUS_KEYS, fmtDate, splitHours, todayIST } from '../utils/format';

const WORKED = ['present', 'half_day'];
const blank = { status: '', checkIn: '', checkOut: '', regularHours: '', overtimeHours: '', remarks: '', projectId: '' };

export default function MarkAttendance() {
  const { user } = useAuth();
  const toast = useToast();
  const manager = ['owner', 'admin'].includes(user.role);
  const [date, setDate] = useState(todayIST());
  const [projectId, setProjectId] = useState('');
  const [engineerId, setEngineerId] = useState('');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [correcting, setCorrecting] = useState(null);

  const projects = useFetch('/projects', { status: 'active' });
  const engineers = useFetch('/users', { role: 'engineer', limit: 500, isActive: 'true' }, { skip: !manager });
  const sheet = useFetch('/attendance/sheet', { date, projectId: projectId || undefined, engineerId: engineerId || undefined });
  const s = sheet.data?.settings || { standardHours: 8, halfDayMaxHours: 4 };

  useEffect(() => {
    setEntries({});
    setResult(null);
  }, [date, projectId, engineerId]);

  const rows = useMemo(() => {
    const list = sheet.data?.rows || [];
    const q = search.trim().toLowerCase();
    return q ? list.filter((r) => r.worker.name.toLowerCase().includes(q) || r.worker.employeeId.toLowerCase().includes(q)) : list;
  }, [sheet.data, search]);

  const update = (id, patch) => setEntries((e) => ({ ...e, [id]: { ...blank, ...e[id], ...patch } }));

  const setStatus = (id, status) => {
    const cur = { ...blank, ...entries[id] };
    const patch = { status };
    if (!WORKED.includes(status)) Object.assign(patch, { regularHours: 0, overtimeHours: 0, checkIn: '', checkOut: '' });
    else if (status === 'present') Object.assign(patch, { regularHours: cur.regularHours && cur.status === 'present' ? cur.regularHours : s.standardHours, overtimeHours: cur.overtimeHours || 0 });
    else Object.assign(patch, { regularHours: s.halfDayMaxHours, overtimeHours: cur.overtimeHours || 0 });
    update(id, patch);
  };

  const setTime = (id, key, value) => {
    const cur = { ...blank, ...entries[id], [key]: value };
    const cap = cur.status === 'half_day' ? s.halfDayMaxHours : s.standardHours;
    const split = splitHours(cur.checkIn, cur.checkOut, cap);
    update(id, { [key]: value, ...(split && WORKED.includes(cur.status) ? split : {}) });
  };

  const pending = rows.filter((r) => !r.record);
  const markAll = (status) => pending.forEach((r) => setStatus(r.worker._id, status));
  const toSave = Object.entries(entries).filter(([id, e]) => e.status && pending.some((r) => r.worker._id === id));

  const needsProject = (w) => !projectId && (w.assignedProjectIds?.length || 0) !== 1;

  const save = async () => {
    if (!toSave.length) return toast('Select a status for at least one worker', 'error');
    const missing = toSave.find(([id, e]) => needsProject(rows.find((r) => r.worker._id === id).worker) && !e.projectId);
    if (missing) return toast('Choose a project for every worker with more than one site (or pick a site above)', 'error');
    setSaving(true);
    setResult(null);
    try {
      const { data } = await api.post('/attendance/bulk', {
        date,
        projectId: projectId || undefined,
        entries: toSave.map(([workerId, e]) => ({
          workerId,
          status: e.status,
          projectId: e.projectId || undefined,
          checkIn: e.checkIn || null,
          checkOut: e.checkOut || null,
          regularHours: Number(e.regularHours) || 0,
          overtimeHours: Number(e.overtimeHours) || 0,
          remarks: e.remarks,
        })),
      });
      setResult(data);
      toast(data.message, data.skipped.length ? 'error' : 'success');
      setEntries((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => data.skipped.some((x) => x.workerId === id))));
      sheet.reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const marked = (sheet.data?.rows || []).filter((r) => r.record).length;
  const total = sheet.data?.rows.length || 0;

  return (
    <>
      <PageHeader
        eyebrow="Daily attendance"
        title="Mark"
        highlight="Attendance"
        description="Select a date and site, set each worker’s status and hours, then save. Saved records are locked and can only be changed through Correct."
      />

      <Card className="mb-4" bodyClass="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Attendance date">
          <input className="input" type="date" value={date} max={todayIST()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        <Field label="Project / site">
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">All my sites</option>
            {projects.data?.items.map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
          </Select>
        </Field>
        {manager && (
          <Field label="Site engineer">
            <Select value={engineerId} onChange={(e) => setEngineerId(e.target.value)}>
              <option value="">All engineers</option>
              {engineers.data?.items.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Search worker">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input className="input pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or ID" />
          </div>
        </Field>
      </Card>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <CalendarDays className="h-4 w-4 text-brand" /> {fmtDate(date)} · <b className="text-navy-900">{marked}</b> of {total} marked
          {sheet.data && !sheet.data.canCorrect && <span className="text-xs text-amber-700">(correction window closed for this date)</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={CheckCheck} onClick={() => markAll('present')} disabled={!pending.length}>All pending present</Button>
          <Button size="sm" variant="outline" icon={Eraser} onClick={() => setEntries({})} disabled={!Object.keys(entries).length}>Clear</Button>
        </div>
      </div>

      <ErrorBox message={sheet.error} onRetry={sheet.reload} />
      {result?.skipped?.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">Not saved:</p>
          <ul className="mt-1 list-inside list-disc text-xs">
            {result.skipped.map((x) => <li key={x.workerId}>{x.name || x.workerId}: {x.reason}</li>)}
          </ul>
        </div>
      )}

      {sheet.loading && !sheet.data ? (
        <Spinner />
      ) : !rows.length ? (
        <div className="card"><EmptyState icon={Users} title="No workers to show" description={user.role === 'engineer' ? 'No active workers are assigned to you for this site.' : 'No active workers match these filters.'} /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden grid-cols-[minmax(180px,1.4fr)_minmax(250px,2fr)_92px_92px_74px_74px_minmax(120px,1fr)] gap-3 border-b border-line bg-brand-50/60 px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-ink-mute xl:grid">
            <span>Worker</span><span>Status</span><span>In</span><span>Out</span><span>Hours</span><span>OT</span><span>Remarks</span>
          </div>
          <ul className="divide-y divide-line">
            {rows.map(({ worker: w, record: r }) => {
              const e = { ...blank, ...entries[w._id] };
              const worked = WORKED.includes(e.status);
              if (r) {
                return (
                  <li key={w._id} className="grid grid-cols-2 items-center gap-3 bg-slate-50/50 px-4 py-3 sm:grid-cols-4 xl:grid-cols-[minmax(180px,1.4fr)_minmax(250px,2fr)_92px_92px_74px_74px_minmax(120px,1fr)] [&>*:nth-child(1)]:col-span-2 [&>*:nth-child(2)]:col-span-2 [&>*:nth-child(7)]:col-span-2 sm:[&>*:nth-child(1)]:col-span-4 sm:[&>*:nth-child(2)]:col-span-4 sm:[&>*:nth-child(7)]:col-span-4 xl:[&>*]:!col-span-1">
                    <WorkerCell w={w} />
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={r.status} />
                      <span className="flex items-center gap-1 text-xs text-ink-mute"><Lock className="h-3 w-3" /> Saved by {r.markedBy?.name}</span>
                      {r.projectId && <span className="text-xs text-ink-mute">· {r.projectId.projectName}</span>}
                    </div>
                    <span className="text-sm text-ink-soft"><MobileLabel>In</MobileLabel>{r.checkIn || '—'}</span>
                    <span className="text-sm text-ink-soft"><MobileLabel>Out</MobileLabel>{r.checkOut || '—'}</span>
                    <span className="text-sm font-semibold"><MobileLabel>Hours</MobileLabel>{r.regularHours}</span>
                    <span className="text-sm font-semibold"><MobileLabel>OT</MobileLabel>{r.overtimeHours}</span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-ink-soft">{r.remarks}</span>
                      {sheet.data.canCorrect && (
                        <Button size="sm" variant="ghost" icon={PencilLine} onClick={() => setCorrecting({ ...r, workerId: w })}>Correct</Button>
                      )}
                    </div>
                  </li>
                );
              }
              return (
                <li key={w._id} className={`grid grid-cols-2 items-center gap-3 px-4 py-3 sm:grid-cols-4 xl:grid-cols-[minmax(180px,1.4fr)_minmax(250px,2fr)_92px_92px_74px_74px_minmax(120px,1fr)] [&>*:nth-child(1)]:col-span-2 [&>*:nth-child(2)]:col-span-2 [&>*:nth-child(7)]:col-span-2 sm:[&>*:nth-child(1)]:col-span-4 sm:[&>*:nth-child(2)]:col-span-4 sm:[&>*:nth-child(7)]:col-span-4 xl:[&>*]:!col-span-1 ${e.status ? 'bg-brand-50/30' : ''}`}>
                  <div>
                    <WorkerCell w={w} />
                    {needsProject(w) && (
                      <Select className="mt-2" value={e.projectId} onChange={(ev) => update(w._id, { projectId: ev.target.value })} aria-label="Project">
                        <option value="">Choose site…</option>
                        {(w.assignedProjectIds?.length ? w.assignedProjectIds : projects.data?.items || []).map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
                      </Select>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Status for ${w.name}`}>
                    {STATUS_KEYS.map((k) => (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={e.status === k}
                        key={k}
                        onClick={() => setStatus(w._id, k)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition ${e.status === k ? `${STATUS[k].cls} ring-2` : 'bg-white text-ink-soft ring-line hover:ring-brand'}`}
                      >
                        {STATUS[k].label}
                      </button>
                    ))}
                  </div>
                  <label className="block"><MobileLabel>In</MobileLabel><input className="input !px-2 !py-2" type="time" value={e.checkIn} disabled={!worked} onChange={(ev) => setTime(w._id, 'checkIn', ev.target.value)} aria-label="Check-in" /></label>
                  <label className="block"><MobileLabel>Out</MobileLabel><input className="input !px-2 !py-2" type="time" value={e.checkOut} disabled={!worked} onChange={(ev) => setTime(w._id, 'checkOut', ev.target.value)} aria-label="Check-out" /></label>
                  <label className="block"><MobileLabel>Hours</MobileLabel><input className="input !px-2 !py-2" type="number" min="0" max={e.status === 'half_day' ? s.halfDayMaxHours : s.standardHours} step="0.25" value={e.regularHours} disabled={!worked} onChange={(ev) => update(w._id, { regularHours: ev.target.value })} aria-label="Regular hours" /></label>
                  <label className="block"><MobileLabel>OT</MobileLabel><input className="input !px-2 !py-2" type="number" min="0" max={s.maxOvertimeHours} step="0.25" value={e.overtimeHours} disabled={!worked} onChange={(ev) => update(w._id, { overtimeHours: ev.target.value })} aria-label="Overtime hours" /></label>
                  <input className="input !py-2" value={e.remarks} onChange={(ev) => update(w._id, { remarks: ev.target.value })} placeholder="Remarks" aria-label="Remarks" />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft"><b className="text-navy-900">{toSave.length}</b> ready to save · Regular day {s.standardHours} h · half day up to {s.halfDayMaxHours} h</p>
          <Button icon={Save} onClick={save} loading={saving} disabled={!toSave.length} size="lg">Save attendance</Button>
        </div>
      </div>

      {correcting && (
        <CorrectionModal
          record={correcting}
          settings={s}
          projects={correcting.workerId.assignedProjectIds || []}
          onClose={() => setCorrecting(null)}
          onSaved={() => {
            setCorrecting(null);
            sheet.reload();
          }}
        />
      )}
    </>
  );
}

const MobileLabel = ({ children }) => <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-ink-mute xl:hidden">{children}</span>;

function WorkerCell({ w }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white">{w.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
      <div className="min-w-0">
        <p className="truncate font-medium text-navy-900">{w.name}</p>
        <p className="truncate text-xs text-ink-mute">{w.employeeId}{w.designation ? ` · ${w.designation}` : ''}</p>
      </div>
    </div>
  );
}
