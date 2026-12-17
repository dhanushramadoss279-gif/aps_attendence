/**
 * Pluggable SMS delivery for OTPs. Chosen with SMS_PROVIDER in server/.env:
 *   console  – prints the OTP to the server log. Development only; refused in production.
 *   msg91    – MSG91 Flow API (DLT-approved template with an ##otp## variable)
 *   fast2sms – Fast2SMS DLT route (DLT-approved template with one {#var#} for the OTP)
 *
 * sendOtp() resolves to true/false and never throws; failures are logged without the OTP.
 */
const env = require('../config/env');
const { maskPhone } = require('../utils/phone');

const PROVIDERS = ['console', 'msg91', 'fast2sms'];
const TIMEOUT_MS = 10_000;

/** Throws a clear error when the SMS configuration cannot work. Called at server start. */
function assertSmsConfig(cfg = env.sms, isProd = env.isProd) {
  const p = cfg.provider;
  if (!PROVIDERS.includes(p)) throw new Error(`SMS_PROVIDER must be one of: ${PROVIDERS.join(', ')} (got "${p}")`);
  if (p === 'console' && isProd) {
    throw new Error(
      'SMS_PROVIDER=console prints OTPs to the server log and is not allowed when NODE_ENV=production. ' +
        'Set SMS_PROVIDER=msg91 or SMS_PROVIDER=fast2sms with its keys in server/.env.'
    );
  }
  const need = {
    msg91: { authKey: 'MSG91_AUTH_KEY', templateId: 'MSG91_TEMPLATE_ID', senderId: 'MSG91_SENDER_ID' },
    fast2sms: { apiKey: 'FAST2SMS_API_KEY', senderId: 'FAST2SMS_SENDER_ID', templateId: 'FAST2SMS_TEMPLATE_ID' },
  }[p] || {};
  const missing = Object.entries(need).filter(([k]) => !cfg[p][k]).map(([, envName]) => envName);
  if (missing.length) throw new Error(`SMS_PROVIDER=${p} needs ${missing.join(', ')} in server/.env`);
}

const redact = (text, otp) => String(text || '').split(otp).join('******').slice(0, 300);

async function post(url, { headers, body }) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON reply */
  }
  return { ok: res.ok, status: res.status, json, text };
}

const senders = {
  async console(phone, otp) {
    console.log(`[OTP] ${maskPhone(phone)}: ${otp}`);
    return { ok: true };
  },

  // https://docs.msg91.com – Flow API (v5). Template variable name: otp
  async msg91(phone, otp) {
    const c = env.sms.msg91;
    const r = await post('https://control.msg91.com/api/v5/flow/', {
      headers: { authkey: c.authKey },
      body: { template_id: c.templateId, sender: c.senderId, short_url: '0', recipients: [{ mobiles: phone.replace('+', ''), otp }] },
    });
    const ok = r.ok && r.json?.type !== 'error';
    return { ok, detail: `HTTP ${r.status} ${r.json?.message || r.text}` };
  },

  // https://docs.fast2sms.com – DLT route. "message" is the DLT message/template ID registered on Fast2SMS
  async fast2sms(phone, otp) {
    const c = env.sms.fast2sms;
    const r = await post('https://www.fast2sms.com/dev/bulkV2', {
      headers: { authorization: c.apiKey },
      body: { route: 'dlt', sender_id: c.senderId, message: c.templateId, variables_values: otp, numbers: phone.replace(/^\+91/, ''), flash: 0 },
    });
    const ok = r.ok && r.json?.return === true;
    return { ok, detail: `HTTP ${r.status} ${JSON.stringify(r.json?.message ?? r.text)}` };
  },
};

async function sendOtp(phone, otp) {
  const provider = env.sms.provider;
  try {
    const send = senders[provider];
    if (!send) throw new Error(`Unknown SMS_PROVIDER "${provider}"`);
    if (provider === 'console' && env.isProd) throw new Error('console provider is disabled in production');
    const r = await send(phone, otp);
    if (!r.ok) console.error(`[sms] ${provider} failed for ${maskPhone(phone)}: ${redact(r.detail, otp)}`);
    return r.ok;
  } catch (err) {
    const why = err.name === 'TimeoutError' ? `timed out after ${TIMEOUT_MS / 1000}s` : redact(err.message, otp);
    console.error(`[sms] ${provider} failed for ${maskPhone(phone)}: ${why}`);
    return false;
  }
}

module.exports = { sendOtp, assertSmsConfig, PROVIDERS };
