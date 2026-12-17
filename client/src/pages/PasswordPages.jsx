import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Smartphone } from 'lucide-react';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import { Button, ErrorBox, Field } from '../components/ui';
import { PHONE_ERROR, fmtPhone, normalizePhone } from '../utils/format';

const RESEND_SECONDS = 60;

/** Self-service reset: mobile number -> OTP by SMS -> new password */
export function ForgotPassword() {
  const nav = useNavigate();
  const [step, setStep] = useState('phone'); // phone | otp | done
  const [phone, setPhone] = useState('');
  const [f, setF] = useState({ otp: '', newPassword: '', confirm: '' });
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (left <= 0) return undefined;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    const normalized = normalizePhone(phone);
    if (!normalized) return setError(PHONE_ERROR);
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/otp/request', { phone: normalized });
      setInfo(data.message);
      setStep('otp');
      setLeft(RESEND_SECONDS);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(f.otp)) return setError('Enter the 6-digit OTP');
    if (f.newPassword !== f.confirm) return setError('Passwords do not match');
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/otp/verify', { phone: normalizePhone(phone), otp: f.otp, newPassword: f.newPassword });
      setInfo(data.message);
      setStep('done');
      setTimeout(() => nav('/login', { replace: true }), 2500);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset your"
      highlight="Password."
      subtitle={step === 'phone' ? 'Enter the mobile number saved on your account. We will send a 6-digit OTP by SMS.' : step === 'otp' ? `Enter the OTP sent to ${fmtPhone(normalizePhone(phone))} and choose a new password.` : undefined}
    >
      <div className="card space-y-4 p-6">
        <ErrorBox message={error} />
        {step === 'phone' && (
          <form onSubmit={sendOtp} className="space-y-4" noValidate>
            <Field label="Mobile number" hint="Your administrator can add or change it if it is missing.">
              <div className="relative">
                <Smartphone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
                <input className="input pl-10" type="tel" inputMode="tel" autoComplete="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98400 12345" />
              </div>
            </Field>
            <Button type="submit" className="w-full" size="lg" loading={loading} arrow>Send OTP</Button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={reset} className="space-y-4" noValidate>
            {info && <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-navy-900">{info}</p>}
            <Field label="6-digit OTP" hint="Valid for 5 minutes.">
              <input
                className="input text-center font-mono text-lg tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                value={f.otp}
                onChange={(e) => setF({ ...f, otp: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                placeholder="••••••"
              />
            </Field>
            <Field label="New password" hint="8+ characters, with a letter and a number"><input className="input" type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required autoComplete="new-password" /></Field>
            <Field label="Confirm password"><input className="input" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required autoComplete="new-password" /></Field>
            <Button type="submit" className="w-full" size="lg" loading={loading} arrow>Reset password</Button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" className="font-medium text-ink-mute hover:text-navy-900" onClick={() => { setStep('phone'); setError(''); setF({ otp: '', newPassword: '', confirm: '' }); }}>
                Change number
              </button>
              <button type="button" className="font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-ink-mute disabled:no-underline" disabled={left > 0 || loading} onClick={() => sendOtp()}>
                {left > 0 ? `Resend OTP in ${mm}` : 'Resend OTP'}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{info} Taking you to sign in…</p>}

        <Link to="/login" className="block text-center text-xs font-medium text-brand hover:underline">Back to sign in</Link>
      </div>
    </AuthShell>
  );
}

export function ChangePasswordForm({ onDone }) {
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.newPassword !== f.confirm) return setError('Passwords do not match');
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/change-password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
      setF({ currentPassword: '', newPassword: '', confirm: '' });
      onDone?.();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <ErrorBox message={error} />
      <Field label="Current password"><input className="input" type="password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} required autoComplete="current-password" /></Field>
      <Field label="New password" hint="8+ characters, with a letter and a number"><input className="input" type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} required autoComplete="new-password" /></Field>
      <Field label="Confirm new password"><input className="input" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} required autoComplete="new-password" /></Field>
      <Button type="submit" loading={loading} arrow>Update password</Button>
    </form>
  );
}

export function ForceChangePassword() {
  const { refresh, logout } = useAuth();
  const nav = useNavigate();
  return (
    <AuthShell eyebrow="Security" title="Set your own" highlight="Password." subtitle="Your password was set by an administrator. Choose a new one to continue.">
      <div className="card p-6">
        <ChangePasswordForm
          onDone={async () => {
            await refresh();
            nav('/', { replace: true });
          }}
        />
        <button onClick={logout} className="mt-4 text-xs font-medium text-ink-mute hover:text-navy-900">Log out</button>
      </div>
    </AuthShell>
  );
}
