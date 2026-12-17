import { useState } from 'react';
import { Building2, MapPin, Pencil, Plus, Trash2, Users, HardHat } from 'lucide-react';
import api, { errMsg } from '../api/client';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import { Badge, Button, ConfirmDialog, EmptyState, ErrorBox, Field, IconButton, Modal, PageHeader, Select, Spinner } from '../components/ui';

const STATUS_TONE = { active: 'green', on_hold: 'amber', completed: 'slate' };
const STATUS_LABEL = { active: 'Active', on_hold: 'On hold', completed: 'Completed' };

export default function ProjectsPage() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useFetch('/projects', { status: status || undefined });
  const engineers = useFetch('/users', { role: 'engineer', limit: 500, isActive: 'true' });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/projects/${deleting._id}`);
      toast('Project deleted');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Sites"
        title="Projects &"
        highlight="Sites"
        description="Create and manage construction sites and assign engineers"
        actions={
          <>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" aria-label="Status filter">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
            </Select>
            <Button icon={Plus} onClick={() => setEditing({})}>New project</Button>
          </>
        }
      />
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data ? (
        <Spinner />
      ) : !data?.items.length ? (
        <div className="card">
          <EmptyState icon={Building2} title="No projects yet" description="Create your first site to start assigning workers and marking attendance." action={<Button icon={Plus} onClick={() => setEditing({})}>New project</Button>} />
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((p) => (
            <article key={p._id} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="relative h-24 bg-navy-900 bg-blueprint bg-[size:22px_22px]">
                <div className="absolute -right-6 -top-10 h-32 w-32 rounded-full bg-brand/40 blur-2xl" />
                <span className="absolute left-5 top-4 rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] text-white">{p.projectCode}</span>
                <span className="absolute bottom-0 left-5 grid h-12 w-12 translate-y-1/2 place-items-center rounded-full bg-white text-brand shadow-card ring-4 ring-white">
                  <Building2 className="h-5 w-5" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5 pt-8">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[15px]">{p.projectName}</h3>
                  <Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
                </div>
                {p.siteAddress && <p className="mt-1 flex items-center gap-1 text-xs text-ink-soft"><MapPin className="h-3.5 w-3.5" />{p.siteAddress}</p>}
                {p.clientName && <p className="mt-1 text-xs text-ink-mute">Client: {p.clientName}</p>}
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink-soft">
                  <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-brand" />{p.workerCount || 0} workers</span>
                  <span className="flex items-center gap-1.5"><HardHat className="h-4 w-4 text-brand" />{p.assignedEngineers?.map((e) => e.name).join(', ') || 'No engineer'}</span>
                </div>
                <div className="mt-auto flex justify-end gap-1.5 pt-4">
                  <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(p)} />
                  <IconButton icon={Trash2} label="Delete" onClick={() => setDeleting(p)} className="hover:!border-red-300 hover:!text-red-600" />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {editing && <ProjectForm project={editing} engineers={engineers.data?.items || []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      <ConfirmDialog open={!!deleting} title="Delete project?" message={`${deleting?.projectName} will be deleted. Projects with attendance history cannot be deleted – mark them Completed instead.`} confirmLabel="Delete" danger loading={busy} onClose={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}

function ProjectForm({ project, engineers, onClose, onSaved }) {
  const toast = useToast();
  const isNew = !project._id;
  const d = (v) => (v ? String(v).slice(0, 10) : '');
  const [f, setF] = useState({
    projectName: project.projectName || '',
    projectCode: project.projectCode || '',
    siteAddress: project.siteAddress || '',
    clientName: project.clientName || '',
    status: project.status || 'active',
    startDate: d(project.startDate),
    endDate: d(project.endDate),
    assignedEngineers: (project.assignedEngineers || []).map((e) => e._id || e),
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = { ...f, startDate: f.startDate || null, endDate: f.endDate || null };
    try {
      if (isNew) await api.post('/projects', body);
      else await api.patch(`/projects/${project._id}`, body);
      toast(isNew ? 'Project created' : 'Project updated');
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="lg" title={isNew ? 'New project / site' : `Edit ${project.projectName}`} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" form="project-form" loading={saving}>{isNew ? 'Create project' : 'Save changes'}</Button></>}>
      <form id="project-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><ErrorBox message={error} /></div>
        <Field label="Project name *"><input className="input" value={f.projectName} onChange={set('projectName')} required /></Field>
        <Field label="Project code *"><input className="input" value={f.projectCode} onChange={set('projectCode')} required placeholder="ANV-01" /></Field>
        <Field label="Site address" className="sm:col-span-2"><input className="input" value={f.siteAddress} onChange={set('siteAddress')} /></Field>
        <Field label="Client name"><input className="input" value={f.clientName} onChange={set('clientName')} /></Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="completed">Completed</option>
          </Select>
        </Field>
        <Field label="Start date"><input className="input" type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="End date"><input className="input" type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        <div className="sm:col-span-2">
          <span className="label">Site engineers</span>
          <div className="flex flex-wrap gap-2">
            {engineers.length ? engineers.map((e) => {
              const on = f.assignedEngineers.includes(e._id);
              return (
                <button type="button" key={e._id} onClick={() => setF({ ...f, assignedEngineers: on ? f.assignedEngineers.filter((x) => x !== e._id) : [...f.assignedEngineers, e._id] })} className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${on ? 'bg-brand text-white ring-brand' : 'bg-white text-ink-soft ring-line hover:ring-brand'}`}>
                  {e.name}
                </button>
              );
            }) : <p className="text-xs text-ink-mute">No engineers yet.</p>}
          </div>
        </div>
      </form>
    </Modal>
  );
}
