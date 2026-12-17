/**
 * Indian mobile numbers, stored as E.164: +91 followed by 10 digits starting with 6-9.
 * Accepts e.g. "9840012345", "+91 98400 12345", "098400 12345", "91-98400-12345", "0091 9840012345".
 */
const E164_IN = /^\+91[6-9]\d{9}$/;

function normalizeIndianMobile(input) {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  let d = String(input).trim().replace(/[\s\-().]/g, '');
  if (d.startsWith('+')) {
    if (!d.startsWith('+91')) return null;
    d = d.slice(3);
  } else if (d.startsWith('0091')) d = d.slice(4);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

const isE164Indian = (s) => typeof s === 'string' && E164_IN.test(s);

/** "+919840012345" -> "+91xxxxxx2345" (safe for logs) */
function maskPhone(phone) {
  const s = String(phone || '');
  return s.length >= 4 ? `${s.startsWith('+91') ? '+91' : ''}xxxxxx${s.slice(-4)}` : 'xxxx';
}

module.exports = { normalizeIndianMobile, isE164Indian, maskPhone, PHONE_ERROR: 'Enter a valid 10-digit Indian mobile number (starts with 6-9)' };
