import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';
import { WorkerMonthView } from '../components/WorkerViews';

export default function MyAttendance() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader eyebrow="Read-only" title="My" highlight="Attendance" description="Your daily attendance, hours and overtime. Contact your site engineer if something looks wrong." />
      <WorkerMonthView workerId={user._id} />
    </>
  );
}
