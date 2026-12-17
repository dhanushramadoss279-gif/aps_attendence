import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthShell from '../components/AuthShell';
import { Button, ErrorBox } from '../components/ui';

// Visual hint only: the server decides the role from the account, and the choice is never sent to the API.
const ROLES = [
  { key: 'owner', label: 'Owner', placeholder: 'Owner username' },
  { key: 'admin', label: 'Admin', placeholder: 'Admin username' },
  { key: 'engineer', label: 'Site Engineer', placeholder: 'Site engineer username, e.g. karthik.r' },
  { key: 'worker', label: 'Worker', placeholder: 'Worker username, e.g. ravi.k' },
];

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ username: '', password: '' });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [role, setRole] = useState(null);
  const selected = ROLES.find((r) => r.key === role);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.username.trim() || !form.password) return setError('Enter your username and password');
    setLoading(true);
    setError('');
    try {
      await login(form.username.trim(), form.password);
      nav(loc.state?.from || '/', { replace: true });
    } catch (err) {
      setError(errMsg(err, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell eyebrow="Site attendance portal" title={selected ? `${selected.label} login` : 'Precision Attendance.'} highlight="Every Site, Every Day." subtitle="Sign in with the username and password issued by your administrator.">
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="I am signing in as">
        {ROLES.map((r) => (
          <Button key={r.key} type="button" size="sm" variant={role === r.key ? 'primary' : 'outline'} aria-pressed={role === r.key} onClick={() => setRole(r.key)}>
            {r.label}
          </Button>
        ))}
      </div>
      <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
        <ErrorBox message={error} />
        <label className="block">
          <span className="label">Username</span>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input className="input pl-10" autoComplete="username" autoFocus value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder={selected ? selected.placeholder : 'e.g. ravi.k'} />
          </div>
        </label>
        <label className="block">
          <span className="label">Password</span>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input className="input px-10" type={show ? 'text' : 'password'} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute hover:text-navy-900" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-medium text-brand hover:underline">Forgot password?</Link>
        </div>
        <Button type="submit" className="w-full" size="lg" loading={loading} arrow>Sign in</Button>
      </form>
    </AuthShell>
  );
}
