# SiteAttend: Construction Site Attendance Management (MERN)

A role-based attendance system for construction companies: **Owner → Admin → Site Engineer → Worker**.
The UI copies the visual language of the APS Fabrication reference page: deep navy (`#0B2A5B`) primary buttons and sidebar, `#1E88E5` accent blue with gradient headline words, light-blue page backgrounds, white rounded cards with soft shadows, pill buttons with arrows, small uppercase "eyebrow" labels, and the Poppins typeface.

```
siteattend/
├── server/   Express + Mongoose REST API (JWT cookie auth, RBAC, audit logs, reports)
└── client/   React + Vite + Tailwind + Recharts + Lucide
```

## 1. Requirements
- Node.js 18+ (20 LTS recommended)
- MongoDB 6+ (local `mongod` or MongoDB Atlas)

## 2. Setup

```bash
# API
cd server
cp .env.example .env          # set MONGODB_URI, JWT_SECRET, SETUP_TOKEN
npm install
npm run dev                   # http://localhost:5000

# Web app (second terminal)
cd client
cp .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

> **Atlas `querySrv ECONNREFUSED`?** If the server can't resolve a `mongodb+srv://` URI (seen on some Windows/ISP networks), set `DNS_SERVERS=8.8.8.8,1.1.1.1` in `server/.env`.

Open http://localhost:5173. On an empty database you are sent to **/setup**. Enter the `SETUP_TOKEN` from `server/.env` to create the one and only **Owner** account. Setup turns itself off as soon as an owner exists. After that, remove or rotate `SETUP_TOKEN`.

You can also create the owner from the command line instead (the password is read from an environment variable, so it never shows up in shell history):

```bash
cd server
OWNER_PASSWORD='StrongPass123' npm run create-owner -- --name "Owner Name" --employeeId OWN001 --username owner --phone 9840012345
```

### Typical first steps
1. Owner: **Admin Management → Add admin**
2. Admin: **Projects → New project**, then **Site Engineers → Add engineer** (pick projects), then **Workers → Add worker** (pick engineer and project)
3. Engineer: **Mark Attendance**. Pick a date and site, set the status, hours and OT for each worker, then click **Save attendance**
4. Worker: logs in and sees their own dashboard, calendar and monthly history (read-only)

New accounts get a temporary password and must change it at first login.

### Demo data
With the API running, fill the app with sample data through its own REST API (so validation, password hashing and audit logs all apply):

```bash
cd server
npm run seed:demo
# If an owner already exists, pass that owner's login (PowerShell: $env:OWNER_USERNAME="..."; $env:OWNER_PASSWORD="...")
OWNER_USERNAME=<owner> OWNER_PASSWORD=<password> npm run seed:demo
```

It creates 1 admin, 3 projects, 2 site engineers, 8 workers and the last 10 days of attendance (marked by the engineers). Re-running skips anything that already exists.
Every demo account gets a unique demo mobile: owner +91 90000 00001, admin1 …02, eng1 …03, eng2 …04, worker1–worker8 …05–…12. Existing demo users without a mobile get one added.

| Role | Name | Username | Password |
|---|---|---|---|
| Owner (only if the script created it) | Demo Owner | `owner` | `Demo@1234` |
| Admin | Demo Admin | `admin1` | `Demo@1234` |
| Site Engineer | Karthik Raman | `eng1` | `Demo@1234` |
| Site Engineer | Priya Sundar | `eng2` | `Demo@1234` |
| Worker | W001–W008 | `worker1` … `worker8` | `Demo@1234` |

> **Warning:** every demo account shares a known password. Deactivate the demo accounts or change their passwords before using the app for real.

### Mobile OTP password reset
Every user (owner, admin, engineer, worker) can reset their own password from **Forgot password?** on the login page:

1. Enter the mobile number saved on the account → **Send OTP**. The reply is always *"If this number is registered, an OTP has been sent"*, so the app never reveals which numbers are registered.
2. Enter the 6-digit OTP (valid **5 minutes**), a new password and its confirmation → **Reset password**. **Resend OTP** unlocks after 60 seconds.

Rules: at most one OTP per minute and **5 per hour** per number, plus a per-IP limit. Only a hash of the OTP is stored (HMAC-SHA256 with a pepper derived from `JWT_SECRET`). After **5 wrong attempts** the OTP stops working and a new one is needed. Wrong, expired and used OTPs all get *"OTP is invalid or expired"*. A successful reset logs out every existing session and is written to the audit log as `PASSWORD_RESET_OTP`.

**Mobile numbers** are stored as `+91XXXXXXXXXX` (10-digit Indian mobiles starting with 6-9; `98400 12345`, `+91 98400 12345` and `098400 12345` are all accepted). A mobile number is required for new accounts and at `/setup`, and two accounts cannot share one. Older accounts without a number keep working, but they can't use OTP reset until an admin adds one (the users list flags them). Numbers saved in other formats before this feature can be normalised with `npm run migrate:phones` (dry run), then `npm run migrate:phones -- --apply`.

**SMS settings** (`server/.env`):

| Key | Purpose |
|---|---|
| `SMS_PROVIDER` | `console` (default, **development only**), `msg91` or `fast2sms` |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID` | MSG91 Flow API: auth key, DLT-approved Flow template (variable named `otp`), sender ID |
| `FAST2SMS_API_KEY`, `FAST2SMS_SENDER_ID`, `FAST2SMS_TEMPLATE_ID` | Fast2SMS DLT route: API key, DLT sender ID, DLT message/template ID (one `{#var#}` for the OTP) |

- `SMS_PROVIDER=console` prints `[OTP] +91xxxxxx1234: 123456` to the API terminal. It exists for local development only: with `NODE_ENV=production` the server **refuses to start** when it is set.
- **Indian SMS needs DLT registration.** Before a provider can deliver OTPs you must register your business (entity), a sender ID (header) and an OTP **content template** on a DLT portal (through or alongside your provider) and get it approved. Unregistered messages are blocked by the operators. Check the provider's current API docs when you set it up, since template variable names and fields are defined in your provider account.
- If sending fails (provider error or the 10-second timeout), the API logs the error without the OTP and still returns the generic reply.

## 3. Production

```bash
cd client && npm run build            # builds client/dist
cd ../server
# .env: NODE_ENV=production, COOKIE_SECURE=true, SERVE_CLIENT=true, CLIENT_ORIGIN=https://your.domain, APP_URL=https://your.domain
npm start
```
With `SERVE_CLIENT=true` the API also serves the built React app, so everything runs on one origin. Put it behind HTTPS (Nginx, Caddy or a PaaS). `trust proxy` is already on.

## 4. Key behaviour

| Area | How it works |
|---|---|
| **Monthly history** | Every record stores `dateKey` (`YYYY-MM-DD`) and `monthKey` (`YYYY-MM`) in **Asia/Kolkata**. All totals are calculated from the stored records at query time. Nothing is reset or overwritten when a month changes; June and July are always computed separately. |
| **Duplicates** | Unique index on worker + project + date (as specified), plus a unique index on worker + date so the same day can never be counted twice across two sites. |
| **Corrections** | Saved rows are locked. **Correct** updates the same record (so nothing is double counted), requires a reason, and writes old and new values to the append-only `AuditLog`. Engineers may correct only inside the configured window (default 3 days). Admins and the Owner can correct at any time and can remove a wrong record (with a reason). |
| **Hours** | Regular hours ≤ standard day (default 8). Extra time must be entered as overtime and is never added to regular hours. Absent, Leave and Holiday always store 0 hours. Half Day counts as `halfDayCredit` (default 0.5) working days and is capped at `halfDayMaxHours`. All of these are in **Settings**. |
| **Attendance %** | Working days ÷ marked days excluding holidays. |
| **Transfers** | Moving a worker changes who can see and mark them from now on. Each past record keeps the engineer who was responsible on that day. |
| **Deletion** | Users and projects with attendance history cannot be deleted, only deactivated or completed, so history is never lost. |

## 5. Security
- bcrypt hashing (cost 12) using `bcryptjs`, a pure-JS bcrypt with no native build step. No plain-text passwords are stored anywhere.
- JWT in an **HTTP-only** cookie (`SameSite`, `Secure` in production). The user is reloaded from the DB on every request. Changing a password or deactivating an account invalidates existing sessions (`tokenVersion`).
- Every permission is checked **server-side**. Engineers' queries are always intersected with their assigned workers, and a worker's queries are pinned to their own ID whatever the client sends.
- Helmet (with CSP), CORS allow-list, global and login rate limits, account lock after 5 failed logins, timing-safe login.
- CSRF protection: state-changing requests need the `X-Requested-With` header.
- Input validation with zod and Mongoose validators; CSV exports are protected against formula injection.
- Password reset: users reset their own password with a 6-digit **mobile OTP** (see [Mobile OTP password reset](#mobile-otp-password-reset)). Admins can also reset a user's password, which forces a change at next login.

## 6. Tests

```bash
cd server
npm test            # unit tests: calculations, half-day rule, IST dates, scope guard, CSV/XLSX/PDF exports
```

End-to-end role test: run it against a running API with an **empty, throwaway** database:

```bash
# terminal 1
# terminal 1 (SMS_PROVIDER=console; the API output goes to a file the test reads OTPs from)
MONGODB_URI=mongodb://127.0.0.1:27017/siteattend_e2e npm start > api.log 2>&1
# terminal 2
API_URL=http://localhost:5000 SETUP_TOKEN=<value from .env> OTP_LOG=api.log npm run test:e2e
```

PowerShell:
```powershell
# terminal 1
$env:MONGODB_URI="<your URI, database name changed to siteattend_e2e>"; npm start *> api.log
# terminal 2
$env:API_URL="http://localhost:5000"; $env:SETUP_TOKEN="<value from .env>"; $env:OTP_LOG="api.log"; npm run test:e2e
```
To empty the test database between runs, drop it (or, if your Atlas user cannot run `dropDatabase`, drop each of its collections).
It creates an owner, an admin, two engineers and four workers, then checks each role's permissions, saving, duplicate and future-date blocking, corrections with audit, June/July separation, half-day credit, transfers, dashboards, all 7 reports with PDF/Excel/CSV export, CSRF and deactivation. It also tests mobile OTP reset: identical replies for registered and unknown numbers, reading the OTP from the console provider, wrong and reused OTPs, the new password, revoked sessions, the audit entry, the 5-attempt lock and the 60-second resend wait.

## 7. API overview
`/api/auth` (setup, login, logout, me, change-password, otp/request, otp/verify) · `/api/users` (CRUD, transfer, reset password) · `/api/projects` · `/api/attendance` (sheet, bulk, correct, delete, list, summary, calendar, monthly-history, audit) · `/api/dashboard` (owner, admin, engineer, worker, monitoring) · `/api/reports/:type?format=json|csv|xlsx|pdf` · `/api/settings` (+ `/audit-logs`)
