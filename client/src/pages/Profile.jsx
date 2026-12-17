import { BadgeCheck, Briefcase, HardHat, Mail, Phone, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, PageHeader } from '../components/ui';
import { ChangePasswordForm } from './PasswordPages';
import { ROLE_LABEL, fmtDateTime, fmtPhone } from '../utils/format';

export default function Profile() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const rows = [
    [User, 'Username', `@${user.username}`],
    [BadgeCheck, 'Employee ID', user.employeeId],
    [Briefcase, 'Role', ROLE_LABEL[user.role]],
    [Phone, 'Mobile', user.phone ? fmtPhone(user.phone) : 'Not set: ask your administrator to add it (needed for OTP password reset)'],
    [Mail, 'Email', user.email || '—'],
    ...(user.role === 'worker' ? [[HardHat, 'Site engineer', user.assignedEngineerId?.name || 'Unassigned']] : []),
    ...(['worker', 'engineer'].includes(user.role) ? [[Briefcase, 'Projects', user.assignedProjectIds?.map((p) => p.projectName).join(', ') || '—']] : []),
  ];
  return (
    <>
      <PageHeader eyebrow="Account" title="My" highlight="Profile" description="Contact your administrator to change your details" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card bodyClass="p-0">
          <div className="flex items-center gap-4 bg-navy-900 bg-blueprint bg-[size:24px_24px] px-6 py-6 text-white">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-white text-lg font-bold text-navy-900">{user.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
            <div>
              <p className="text-lg font-bold">{user.name}</p>
              <p className="text-xs text-brand-300">Last login {fmtDateTime(user.lastLoginAt)}</p>
            </div>
          </div>
          <dl className="divide-y divide-line">
            {rows.map(([Icon, k, v]) => (
              <div key={k} className="flex items-center gap-3 px-6 py-3 text-sm">
                <span className="chip-icon h-8 w-8"><Icon className="h-4 w-4" /></span>
                <dt className="w-32 text-ink-mute">{k}</dt>
                <dd className="font-medium text-navy-900">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title="Change password" subtitle="You’ll stay signed in on this device; other sessions are signed out">
          <ChangePasswordForm onDone={() => { toast('Password updated'); refresh(); }} />
        </Card>
      </div>
    </>
  );
}
