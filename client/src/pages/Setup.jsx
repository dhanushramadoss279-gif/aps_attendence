import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import { Button, ErrorBox, Field } from '../components/ui';
import { PHONE_ERROR, normalizePhone } from '../utils/format';

export default function Setup() {
  const { setUser, setSetupRequired } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ setupToken: '', companyName: '', name: '', employeeId: '', username: '', phone: '', password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.password !== f.confirm) return setError('Passwords do not match');
    const phone = normalizePhone(f.phone);
    if (!phone) return setError(PHONE_ERROR);
    setLoading(true);
    setError('');
    try {
      const { confirm, ...body } = f;
      const { data } = await api.post('/auth/setup', { ...body, phone });
      setSetupRequired(false);
      setUser(data.user);
      nav('/', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell eyebrow="First-time setup" title="Create the" highlight="Owner Account." subtitle="This one-time step needs the SETUP_TOKEN from the server’s .env file. It is disabled as soon as an owner exists.">
      <form onSubmit={submit} className="card grid gap-4 p-6 sm:grid-cols-2">
        <div className="sm:col-span-2"><ErrorBox message={error} /></div>
        <Field label="Setup token" className="sm:col-span-2"><input className="input" type="password" value={f.setupToken} onChange={set('setupToken')} required /></Field>
        <Field label="Company name" className="sm:col-span-2"><input className="input" value={f.companyName} onChange={set('companyName')} placeholder="APS Fabrication" /></Field>
        <Field label="Full name"><input className="input" value={f.name} onChange={set('name')} required /></Field>
        <Field label="Employee ID"><input className="input" value={f.employeeId} onChange={set('employeeId')} required placeholder="OWN001" /></Field>
        <Field label="Username"><input className="input" value={f.username} onChange={set('username')} required autoComplete="username" /></Field>
        <Field label="Mobile number" hint="Used to reset your password by OTP"><input className="input" type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} required placeholder="98400 12345" autoComplete="tel" /></Field>
        <Field label="Password" hint="8+ characters, with a letter and a number"><input className="input" type="password" value={f.password} onChange={set('password')} required autoComplete="new-password" /></Field>
        <Field label="Confirm password"><input className="input" type="password" value={f.confirm} onChange={set('confirm')} required autoComplete="new-password" /></Field>
        <Button type="submit" className="sm:col-span-2" size="lg" loading={loading} arrow>Create owner &amp; continue</Button>
      </form>
    </AuthShell>
  );
}
