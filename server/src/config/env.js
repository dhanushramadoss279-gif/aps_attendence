require('dotenv').config();

const required = ['MONGODB_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    // eslint-disable-next-line no-console
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production');
  process.exit(1);
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI,
  // Optional DNS servers for resolving mongodb+srv:// records (comma-separated)
  dnsServers: (process.env.DNS_SERVERS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  setupToken: process.env.SETUP_TOKEN || '',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  // SMS for OTP password reset: console (development only) | msg91 | fast2sms
  sms: {
    provider: (process.env.SMS_PROVIDER || 'console').trim().toLowerCase(),
    msg91: {
      authKey: process.env.MSG91_AUTH_KEY || '',
      templateId: process.env.MSG91_TEMPLATE_ID || '',
      senderId: process.env.MSG91_SENDER_ID || '',
    },
    fast2sms: {
      apiKey: process.env.FAST2SMS_API_KEY || '',
      senderId: process.env.FAST2SMS_SENDER_ID || '',
      templateId: process.env.FAST2SMS_TEMPLATE_ID || '',
    },
  },
  serveClient: process.env.SERVE_CLIENT === 'true',
  timezone: 'Asia/Kolkata',
};
