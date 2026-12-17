const env = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');

// Register models before index sync
require('./models/User');
require('./models/Project');
require('./models/Attendance');
require('./models/AuditLog');
require('./models/Setting');

// Refuse to start with an unusable or unsafe SMS setup (e.g. console OTPs in production)
try {
  require('./services/sms').assertSmsConfig();
} catch (err) {
  console.error(`Server not started: ${err.message}`);
  process.exit(1);
}

(async () => {
  try {
    await connectDB();
    const app = createApp();
    app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
})();
