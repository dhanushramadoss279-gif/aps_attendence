import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, HardHat, Phone, Briefcase } from 'lucide-react';
import useFetch from '../hooks/useFetch';
import { ErrorBox, PageHeader, Spinner, Badge } from '../components/ui';
import { WorkerMonthView, YearHistory } from '../components/WorkerViews';
import { fmtPhone } from '../utils/format';

export default function WorkerDetail() {
  const { id } = useParams();
  const { data, loading, error } = useFetch(`/users/${id}`);
  const [month, setMonth] = useState(null);
  if (loading) return <Spinner />;
  if (error) return <ErrorBox message={error} />;
  const w = data.user;
  return (
    <>
      <button onClick={() => window.history.back()} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-brand"><ArrowLeft className="h-3.5 w-3.5" /> Back</button>
      <PageHeader eyebrow={`Worker · ${w.employeeId}`} title={w.name} description={w.designation} actions={!w.isActive && <Badge>Inactive</Badge>} />
      <div className="mb-6 flex flex-wrap gap-3 text-sm">
        <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-line"><HardHat className="h-4 w-4 text-brand" />{w.assignedEngineerId?.name || 'Unassigned'}</span>
        <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-line"><Briefcase className="h-4 w-4 text-brand" />{w.assignedProjectIds?.map((p) => p.projectName).join(', ') || 'No project'}</span>
        {w.phone && <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-line"><Phone className="h-4 w-4 text-brand" />{fmtPhone(w.phone)}</span>}
      </div>
      <WorkerMonthView key={month || 'current'} workerId={id} initialMonth={month || undefined} />
      <div className="mt-6">
        <YearHistory workerId={id} onPickMonth={(m) => { setMonth(m); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      </div>
    </>
  );
}
