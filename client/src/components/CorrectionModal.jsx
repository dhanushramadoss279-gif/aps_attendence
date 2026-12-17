import { useEffect, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, ErrorBox, Field, Modal, Select } from './ui';
import { STATUS, STATUS_KEYS, fmtDate, fmtDateTime, splitHours } from '../utils/format';

const WORKED = ['present', 'half_day'];

/** Controlled correction of an existing record: reason required, every change audit-logged */
export default function CorrectionModal({ record, settings, projects = [], onClose, onSaved }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({
    status: record.status,
    projectId: record.projectId?._id || record.projectId,
    checkIn: record.checkIn || '',
    checkOut: record.checkOut || '',
    regularHours: record.regularHours ?? 0,
    overtimeHours: record.overtimeHours ?? 0,
    remarks: record.remarks || '',
    reason: '',
  });
  const [trail, setTrail] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const std = settings?.standardHours ?? 8;

  useEffect(() => {
    api.get(`/attendance/${record._id}/audit`).then((r) => setTrail(r.data.items)).catch(() => {});
  }, [record._id]);

  const setStatus = (status) => {
    const next = { ...f, status };
    if (!WORKED.includes(status)) Object.assign(next, { regularHours: 0, overtimeHours: 0, checkIn: '', checkOut: '' });
    else if (status === 'half_day' && next.regularHours > (settings?.halfDayMaxHours ?? std / 2)) next.regularHours = settings?.halfDayMaxHours ?? std / 2;
    else if (status === 'present' && !next.regularHours) next.regularHours = std;
    setF(next);
  };
  const setTime = (k, v) => {
    const next = { ...f, [k]: v };
    const split = splitHours(next.checkIn, next.checkOut, f.status === 'half_day' ? settings?.halfDayMaxHours ?? std / 2 : std);
    if (split && WORKED.includes(f.status)) Object.assign(next, split);
    setF(next);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.put(`/attendance/${record._id}`, f);
      toast('Attendance corrected and logged');
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (f.reason.trim().length < 3) return setError('Enter a reason before removing the record');
    setDeleting(true);
    try {
      await api.delete(`/attendance/${record._id}`, { data: { reason: f.reason } });
      toast('Record removed and logged');
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setDeleting(false);
    }
  };

  const worked = WORKED.includes(f.status);
  const options = [...projects];
  if (record.projectId?._id && !options.some((p) => p._id === record.projectId._id)) options.unshift(record.projectId);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Correct attendance · ${record.workerId?.name || ''}`}
      subtitle={`${fmtDate(record.dateKey)} · marked by ${record.markedBy?.name || '—'}`}
      footer={
        <>
          {['owner', 'admin'].includes(user.role) && (
            <Button variant="outline" icon={Trash2} onClick={remove} loading={deleting} className="mr-auto !text-red-600 hover:!border-red-300">Remove record</Button>
          )}
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="correct-form" loading={saving}>Save correction</Button>
        </>
      }
    >
      <form id="correct-form" onSubmit={save} className="space-y-4">
        <ErrorBox message={error} />
        <div className="flex flex-wrap gap-2">
          {STATUS_KEYS.map((k) => (
            <button type="button" key={k} onClick={() => setStatus(k)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition ${f.status === k ? `${STATUS[k].cls} ring-2` : 'bg-white text-ink-soft ring-line'}`}>
              {STATUS[k].label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {options.length > 0 && (
            <Field label="Project / site" className="sm:col-span-2">
              <Select value={f.projectId} onChange={(e) => setF({ ...f, projectId: e.target.value })}>
                {options.map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Check-in"><input className="input" type="time" value={f.checkIn} disabled={!worked} onChange={(e) => setTime('checkIn', e.target.value)} /></Field>
          <Field label="Check-out"><input className="input" type="time" value={f.checkOut} disabled={!worked} onChange={(e) => setTime('checkOut', e.target.value)} /></Field>
          <Field label="Regular hours"><input className="input" type="number" step="0.25" min="0" value={f.regularHours} disabled={!worked} onChange={(e) => setF({ ...f, regularHours: e.target.value })} /></Field>
          <Field label="Overtime hours"><input className="input" type="number" step="0.25" min="0" value={f.overtimeHours} disabled={!worked} onChange={(e) => setF({ ...f, overtimeHours: e.target.value })} /></Field>
          <Field label="Remarks" className="sm:col-span-2"><input className="input" value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
          <Field label="Reason for correction *" className="sm:col-span-2" hint="Stored permanently in the audit log"><input className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} required minLength={3} /></Field>
        </div>
      </form>
      {trail.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-mute"><History className="h-4 w-4" /> Audit trail</p>
          <ol className="space-y-2">
            {trail.map((a) => (
              <li key={a._id} className="rounded-xl border border-line bg-brand-50/40 px-3 py-2 text-xs">
                <p className="font-semibold text-navy-900">{a.action.replace('ATTENDANCE_', '')} · {a.userId?.name} <span className="font-normal text-ink-mute">({fmtDateTime(a.timestamp)})</span></p>
                {a.reason && <p className="text-ink-soft">Reason: {a.reason}</p>}
                {a.oldValues && a.newValues && (
                  <p className="text-ink-soft">
                    {Object.keys(a.newValues)
                      .filter((k) => JSON.stringify(a.oldValues[k]) !== JSON.stringify(a.newValues[k]))
                      .map((k) => `${k}: ${a.oldValues[k] ?? '—'} → ${a.newValues[k] ?? '—'}`)
                      .join(' · ') || 'No field changes'}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Modal>
  );
}
