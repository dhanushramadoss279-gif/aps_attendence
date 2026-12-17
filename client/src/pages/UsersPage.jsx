import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Pencil, KeyRound, ArrowLeftRight, Power, Trash2, Users, HardHat, ShieldCheck, Eye } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBox, Field, IconButton, Modal, PageHeader, Pagination, Select, Spinner, Table } from '../components/ui';
import { PHONE_ERROR, fmtDateTime, fmtPhone, normalizePhone } from '../utils/format';

const META = {
  admin: { title: 'Admin', highlight: 'Management', icon: ShieldCheck, eyebrow: 'Administrators' },
  engineer: { title: 'Site Engineer', highlight: 'Management', icon: HardHat, eyebrow: 'Engineers' },
  worker: { title: 'Worker', highlight: 'Management', icon: Users, eyebrow: 'Workforce' },
};

export default function UsersPage({ role, readOnly = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const meta = META[role];
  const [q, setQ] = useState({ search: '', engineerId: '', projectId: '', isActive: 'true', page: 1 });
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // {} for new
  const [resetting, setResetting] = useState(null);
  const [transfer, setTransfer] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQ((x) => ({ ...x, search, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = { role, limit: 25, ...q, isActive: q.isActive || undefined, engineerId: q.engineerId || undefined, projectId: q.projectId || undefined };
  const { data, loading, error, reload } = useFetch('/users', params);
  const engineers = useFetch('/users', { role: 'engineer', limit: 500, isActive: 'true' }, { skip: readOnly || role !== 'worker' });
  const projects = useFetch('/projects', {}, { skip: readOnly });

  const toggleActive = async (u) => {
    setBusy(true);
    try {
      const res = await api.patch(`/users/${u._id}`, { isActive: !u.isActive });
      toast(`${u.name} ${u.isActive ? 'deactivated' : 'activated'}`);
      if (res.headers['x-warning']) toast(res.headers['x-warning'], 'error');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const remove = async (u) => {
    setBusy(true);
    try {
      await api.delete(`/users/${u._id}`);
      toast(`${u.name} deleted`);
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const rows = data?.items || [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r._id));

  const columns = [
    ...(role === 'worker' && !readOnly
      ? [{
          key: 'sel',
          label: <input type="checkbox" aria-label="Select all" checked={allSelected} onChange={() => setSelected(allSelected ? [] : rows.map((r) => r._id))} />,
          render: (r) => <input type="checkbox" aria-label={`Select ${r.name}`} checked={selected.includes(r._id)} onClick={(e) => e.stopPropagation()} onChange={() => setSelected((s) => (s.includes(r._id) ? s.filter((x) => x !== r._id) : [...s, r._id]))} />,
        }]
      : []),
    {
      key: 'name',
      label: 'Name',
      render: (r) => (
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand ring-1 ring-brand-100">{r.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
          <div>
            <p className="font-medium text-navy-900">{r.name}</p>
            <p className="text-xs text-ink-mute">@{r.username}{r.designation ? ` · ${r.designation}` : ''}</p>
          </div>
        </div>
      ),
    },
    { key: 'employeeId', label: 'Employee ID', render: (r) => <span className="font-mono text-xs">{r.employeeId}</span> },
    ...(role === 'worker' ? [{ key: 'eng', label: 'Site Engineer', render: (r) => r.assignedEngineerId?.name || <Badge tone="amber">Unassigned</Badge> }] : []),
    ...(role === 'engineer' ? [{ key: 'workerCount', label: 'Workers', align: 'right' }] : []),
    ...(role !== 'admin' ? [{ key: 'proj', label: 'Projects', render: (r) => (r.assignedProjectIds?.length ? r.assignedProjectIds.map((p) => p.projectCode).join(', ') : '—') }] : []),
    {
      key: 'phone',
      label: 'Mobile',
      render: (r) =>
        r.phone ? (
          <span className="whitespace-nowrap">{fmtPhone(r.phone)}</span>
        ) : (
          <span title="No mobile – OTP reset unavailable"><Badge tone="amber">No mobile – OTP reset unavailable</Badge></span>
        ),
    },
    { key: 'status', label: 'Status', render: (r) => (r.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>) },
    ...(!readOnly ? [{ key: 'last', label: 'Last login', render: (r) => <span className="text-xs text-ink-soft">{fmtDateTime(r.lastLoginAt)}</span> }] : []),
    {
      key: 'actions',
      label: '',
      render: (r) => (
        <div className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {role === 'worker' && <IconButton icon={Eye} label="View attendance" onClick={() => nav(`/workers/${r._id}`)} />}
          {role === 'engineer' && <IconButton icon={Eye} label="View engineer" onClick={() => nav(`/monitoring/${r._id}`)} />}
          {!readOnly && (
            <>
              <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(r)} />
              {role === 'worker' && <IconButton icon={ArrowLeftRight} label="Transfer" onClick={() => setTransfer([r])} />}
              <IconButton icon={KeyRound} label="Reset password" onClick={() => setResetting(r)} />
              <IconButton icon={Power} label={r.isActive ? 'Deactivate' : 'Activate'} onClick={() => setConfirm({ type: 'toggle', user: r })} className={r.isActive ? '' : 'text-emerald-600'} />
              <IconButton icon={Trash2} label="Delete" onClick={() => setConfirm({ type: 'delete', user: r })} className="hover:!border-red-300 hover:!text-red-600" />
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow={readOnly ? 'My team' : meta.eyebrow}
        title={readOnly ? 'My' : meta.title}
        highlight={readOnly ? 'Workers' : meta.highlight}
        description={readOnly ? 'Workers assigned to you by the administrator' : `Create accounts, assign and manage ${role}s`}
        actions={!readOnly && (
          <>
            {role === 'worker' && selected.length > 0 && (
              <Button variant="outline" icon={ArrowLeftRight} onClick={() => setTransfer(rows.filter((r) => selected.includes(r._id)))}>
                Transfer {selected.length}
              </Button>
            )}
            <Button icon={Plus} onClick={() => setEditing({})}>Add {role === 'engineer' ? 'engineer' : role}</Button>
          </>
        )}
      />
      <Card bodyClass="p-0">
        <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input className="input pl-10" placeholder="Search name, ID, username, phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {role === 'worker' && !readOnly && (
            <Select value={q.engineerId} onChange={(e) => setQ({ ...q, engineerId: e.target.value, page: 1 })} aria-label="Engineer">
              <option value="">All engineers</option>
              <option value="unassigned">Unassigned</option>
              {engineers.data?.items.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}
            </Select>
          )}
          {role !== 'admin' && !readOnly && (
            <Select value={q.projectId} onChange={(e) => setQ({ ...q, projectId: e.target.value, page: 1 })} aria-label="Project">
              <option value="">All projects</option>
              {projects.data?.items.map((p) => <option key={p._id} value={p._id}>{p.projectName}</option>)}
            </Select>
          )}
          <Select value={q.isActive} onChange={(e) => setQ({ ...q, isActive: e.target.value, page: 1 })} aria-label="Status">
            <option value="true">Active</option>
            <option value="false">Inactive</option>
            <option value="">All</option>
          </Select>
        </div>
        {error && <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div>}
        {loading && !data ? (
          <Spinner />
        ) : (
          <Table
            rows={rows}
            columns={columns}
            onRowClick={role === 'worker' ? (r) => nav(`/workers/${r._id}`) : role === 'engineer' ? (r) => nav(`/monitoring/${r._id}`) : undefined}
            empty={<EmptyState icon={meta.icon} title={`No ${role}s found`} description={readOnly ? 'No workers are assigned to you yet.' : 'Try a different filter or add a new account.'} action={!readOnly && <Button icon={Plus} onClick={() => setEditing({})}>Add {role}</Button>} />}
          />
        )}
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setQ({ ...q, page })} />
      </Card>

      {editing && (
        <UserForm
          role={role}
          user={editing}
          actor={user}
          engineers={engineers.data?.items || []}
          projects={projects.data?.items || []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
      {transfer && (
        <TransferModal
          workers={transfer}
          engineers={engineers.data?.items || []}
          projects={projects.data?.items || []}
          onClose={() => setTransfer(null)}
          onDone={() => {
            setTransfer(null);
            setSelected([]);
            reload();
          }}
        />
      )}
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.type === 'delete' ? 'Delete account?' : confirm?.user?.isActive ? 'Deactivate account?' : 'Activate account?'}
        message={
          confirm?.type === 'delete'
            ? `${confirm?.user?.name} will be permanently deleted. Accounts with attendance history cannot be deleted – deactivate them instead.`
            : confirm?.user?.isActive
              ? `${confirm?.user?.name} will be signed out and won’t be able to log in. Their attendance history is kept.`
              : `${confirm?.user?.name} will be able to log in again.`
        }
        confirmLabel={confirm?.type === 'delete' ? 'Delete' : confirm?.user?.isActive ? 'Deactivate' : 'Activate'}
        danger={confirm?.type === 'delete' || confirm?.user?.isActive}
        loading={busy}
        onClose={() => setConfirm(null)}
        onConfirm={() => (confirm.type === 'delete' ? remove(confirm.user) : toggleActive(confirm.user))}
      />
    </>
  );
}

function UserForm({ role, user, engineers, projects, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !user._id;
  const [f, setF] = useState({
    name: user.name || '',
    employeeId: user.employeeId || '',
    username: user.username || '',
    password: '',
    phone: user.phone || '',
    email: user.email || '',
    designation: user.designation || '',
    assignedEngineerId: user.assignedEngineerId?._id || user.assignedEngineerId || '',
    assignedProjectIds: (user.assignedProjectIds || []).map((p) => p._id || p),
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleProject = (id) => setF({ ...f, assignedProjectIds: f.assignedProjectIds.includes(id) ? f.assignedProjectIds.filter((x) => x !== id) : [...f.assignedProjectIds, id] });

  const phoneOk = normalizePhone(f.phone);
  const submit = async (e) => {
    e.preventDefault();
    if (!phoneOk) return setError(PHONE_ERROR);
    setSaving(true);
    setError('');
    const body = {
      name: f.name,
      employeeId: f.employeeId,
      username: f.username,
      phone: phoneOk,
      email: f.email,
      designation: f.designation,
      ...(role !== 'admin' ? { assignedProjectIds: f.assignedProjectIds } : {}),
      ...(role === 'worker' ? { assignedEngineerId: f.assignedEngineerId || null } : {}),
    };
    try {
      if (isNew) await api.post('/users', { ...body, role, password: f.password });
      else await api.patch(`/users/${user._id}`, body);
      toast(isNew ? `${f.name} created` : 'Changes saved');
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isNew ? `New ${role === 'engineer' ? 'site engineer' : role}` : `Edit ${user.name}`}
      subtitle={isNew ? 'The user will be asked to change this password on first login.' : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="user-form" loading={saving}>{isNew ? 'Create account' : 'Save changes'}</Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><ErrorBox message={error} /></div>
        <Field label="Full name *"><input className="input" value={f.name} onChange={set('name')} required /></Field>
        <Field label="Employee ID *"><input className="input" value={f.employeeId} onChange={set('employeeId')} required placeholder={role === 'worker' ? 'W001' : role === 'engineer' ? 'ENG01' : 'ADM01'} /></Field>
        <Field label="Username *" hint="Lowercase letters, numbers, . _ -"><input className="input" value={f.username} onChange={set('username')} required autoComplete="off" /></Field>
        {isNew && <Field label="Temporary password *" hint="8+ characters, with a letter and a number"><input className="input" type="password" value={f.password} onChange={set('password')} required autoComplete="new-password" /></Field>}
        <Field label="Mobile number *" hint={!isNew && !user.phone ? 'Missing: add it so this user can reset their password by OTP' : 'Indian mobile, used for OTP password reset'} error={f.phone && !phoneOk ? PHONE_ERROR : ''}>
          <input className="input" type="tel" value={f.phone} onChange={set('phone')} inputMode="tel" required placeholder="98400 12345" />
        </Field>
        <Field label="Email"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        {role === 'worker' && <Field label="Trade / designation"><input className="input" value={f.designation} onChange={set('designation')} placeholder="Mason, Welder, Fitter…" /></Field>}
        {role === 'worker' && (
          <Field label="Assigned site engineer">
            <Select value={f.assignedEngineerId} onChange={set('assignedEngineerId')}>
              <option value="">— Unassigned —</option>
              {engineers.map((e) => <option key={e._id} value={e._id}>{e.name} ({e.employeeId})</option>)}
            </Select>
          </Field>
        )}
        {role !== 'admin' && (
          <div className="sm:col-span-2">
            <span className="label">Assigned projects / sites</span>
            {projects.length ? (
              <div className="flex flex-wrap gap-2">
                {projects.map((p) => {
                  const on = f.assignedProjectIds.includes(p._id);
                  return (
                    <button type="button" key={p._id} onClick={() => toggleProject(p._id)} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${on ? 'bg-brand text-white ring-brand' : 'bg-white text-ink-soft ring-line hover:ring-brand'}`}>
                      {p.projectName}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink-mute">No projects yet – create one under Projects.</p>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }) {
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post(`/users/${user._id}/reset-password`, { newPassword: pw });
      toast(`Password reset for ${user.name}. Share it securely.`);
      onClose();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`Reset password · ${user.name}`} subtitle="The user is signed out everywhere and must change it at next login." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="reset-form" loading={saving}>Reset password</Button></>}>
      <form id="reset-form" onSubmit={submit} className="space-y-3">
        <ErrorBox message={error} />
        <Field label="New temporary password" hint="8+ characters, with a letter and a number"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="new-password" /></Field>
      </form>
    </Modal>
  );
}

function TransferModal({ workers, engineers, projects, onClose, onDone }) {
  const toast = useToast();
  const [engineerId, setEngineerId] = useState('');
  const [projectIds, setProjectIds] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post('/users/transfer', { workerIds: workers.map((w) => w._id), engineerId: engineerId || null, projectIds: projectIds || undefined, reason });
      toast(data.message);
      onDone();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Transfer ${workers.length} worker(s)`} subtitle={workers.map((w) => w.name).join(', ')} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={saving} icon={ArrowLeftRight}>Transfer</Button></>}>
      <div className="space-y-4">
        <ErrorBox message={error} />
        <Field label="New site engineer">
          <Select value={engineerId} onChange={(e) => setEngineerId(e.target.value)}>
            <option value="">— Unassigned —</option>
            {engineers.map((e) => <option key={e._id} value={e._id}>{e.name} ({e.employeeId})</option>)}
          </Select>
        </Field>
        <div>
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={projectIds !== null} onChange={(e) => setProjectIds(e.target.checked ? [] : null)} /> Also change project assignment
          </label>
          {projectIds !== null && (
            <div className="mt-2 flex flex-wrap gap-2">
              {projects.map((p) => {
                const on = projectIds.includes(p._id);
                return (
                  <button type="button" key={p._id} onClick={() => setProjectIds(on ? projectIds.filter((x) => x !== p._id) : [...projectIds, p._id])} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ${on ? 'bg-brand text-white ring-brand' : 'bg-white text-ink-soft ring-line'}`}>
                    {p.projectName}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <Field label="Reason (saved in audit log)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Moved to new site" /></Field>
        <p className="text-xs text-ink-mute">Past attendance stays with the engineer who was responsible on that day.</p>
      </div>
    </Modal>
  );
}
