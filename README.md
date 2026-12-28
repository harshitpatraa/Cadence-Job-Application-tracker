# Cadence

A job application tracker for students and early-career developers. Keep every application in one place, move it through the hiring pipeline on a Kanban board, schedule interviews, see which channels actually work, and get an email before something needs your attention.

[![CI](https://github.com/YOUR-USERNAME/cadence/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USERNAME/cadence/actions/workflows/ci.yml)

**Live demo:** https://YOUR-APP.vercel.app

<!-- Add your screenshots to docs/screenshots (see the README there), then these will show. -->
![Dashboard](docs/screenshots/dashboard.png)
![Kanban board](docs/screenshots/board.png)
![Analytics](docs/screenshots/analytics.png)

## Features

- **Applications:** add, edit and delete, with stage, job type, work mode, location, stipend, dates, source, link and notes. A searchable, sortable, paginated table with filters kept in the URL.
- **Kanban board:** drag cards between stages and reorder within a stage, by mouse, touch or keyboard. The order is saved.
- **Interviews:** schedule rounds with type, mode, meeting link, interviewer, prep notes and questions asked, then record the result. Upcoming and past views.
- **Analytics:** response, interview and offer rates, an application funnel, applications per week, results by source and job type, and applications still waiting for a reply.
- **Email reminders:** a digest before interviews and when follow-up dates arrive, with per-person settings.
- **Resume checker:** upload a PDF, DOCX, LaTeX (`.tex`) or TXT resume (or paste the text or LaTeX source), optionally with a job description, and get an ATS-style score out of 100 with a breakdown, a keyword match, and a prioritised list of fixes. Check the same resume against other jobs without uploading again. [How the score works](docs/RESUME_SCORING.md).
- **Accounts:** sign up and sign in with secure, rotating sessions. Everyone only ever sees their own data.
- **Forgot password:** an emailed link, single use and valid for 30 minutes, that signs out every device when the password changes and sends a "your password was changed" email.

## Tech stack

| Layer | Tools |
| --- | --- |
| Client | React 18, Vite, React Router, React Hook Form, Zod, Axios, Tailwind CSS, dnd-kit |
| Server | Node.js, Express, MongoDB with Mongoose, JWT, bcrypt, Zod, Helmet, express-rate-limit |
| Email and jobs | Nodemailer, node-cron |
| Resume parsing | multer (uploads), unpdf (PDF), mammoth (DOCX) |
| Quality | node:test, GitHub Actions CI, OpenAPI document checked against the code |
| Hosting | Vercel (client), Render (API), MongoDB Atlas (database) |

## Engineering highlights

- **Session security.** Short-lived access tokens and rotating refresh tokens live in httpOnly cookies. Refresh tokens are stored only as SHA-256 hashes. Reusing an already-rotated token is treated as theft and revokes every session. The client refreshes silently, and concurrent requests share a single refresh call.
- **Saved Kanban order with one write per move.** Each card stores a number, and a dropped card takes the midpoint of its neighbours' numbers (fractional ordering). If a column gets too crowded it is renumbered. Moves are validated against the server's view of the board.
- **Analytics from history.** Every stage change is recorded, so the funnel counts how far each application *ever* got. A rejected application still counts for the stages it reached.
- **Reminders that never double-send.** Each interview and follow-up date is emailed once, a failed send is retried on the next run, and moving a date earns a fresh reminder. Anything a person typed is escaped before it goes into an email.
- **A scorer you can explain.** The resume score is plain, deterministic rules (sections, contact details, action verbs and numbers in bullets, length, and a keyword match with required versus preferred skills), not a black box. Uploads are type-checked by content, limited in size and pages, read in memory and never written to disk. LaTeX source is converted without running it, and the converter is checked against PDFs compiled from real templates.
- **Password reset done carefully.** The emailed token is random, stored only as a hash, single use, and replaced by any newer one. The form gives the same answer whether or not an email has an account, sends at most one email a minute per account, and responds without waiting for the mail server so timing reveals nothing. The link carries the token after a `#`, so it never reaches a server log or a Referer header. Claiming the link and changing the password is one atomic update, and a normal sign-in cancels a pending link.
- **Defensive API.** Zod validation on every input, ownership checks on every query (other people's records look like they do not exist), escaped search, http/https-only links, rate limits on sign-in and email routes, and one consistent error format.
- **Tests that match production.** Unit tests, database-free HTTP tests, and integration tests that run against a real MongoDB in CI. A test fails if a route is added without documenting it in `docs/openapi.yaml`.

## Getting started

You need **Node.js 20.19 or newer** (or 22.12+) and a MongoDB database. A free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster works.

```bash
# API
cd server
cp .env.example .env     # fill in MONGO_URI and both JWT secrets
npm install
npm run dev              # http://localhost:5000

# Client (second terminal)
cd client
npm install
npm run dev              # http://localhost:5173
```

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
In development the client proxies `/api` to port 5000, so no CORS setup is needed.

### Environment variables (server)

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGO_URI` | yes | | MongoDB connection string |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | yes | | Two different long random strings |
| `CLIENT_URL` | no | `http://localhost:5173` | Allowed origin, and the base for links in emails |
| `PORT` | no | `5000` | |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS` | no | `15m`, `7` | Session lengths |
| `TRUST_PROXY` | no | `1` | Reverse proxies in front of the API (`2` behind Vercel and Render) |
| `AUTH_RATE_LIMIT_MAX`, `API_RATE_LIMIT_MAX`, `RESUME_RATE_LIMIT_MAX` | no | `20`, `300`, `30` | Requests per 15 minutes per IP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | no | | Turns on email reminders |
| `REMINDERS_ENABLED`, `REMINDER_TIMEZONE`, `FOLLOW_UP_HOUR` | no | `true`, `Asia/Kolkata`, `8` | Reminder job behaviour |
| `PASSWORD_RESET_TTL_MINUTES`, `PASSWORD_RESET_RATE_LIMIT_MAX` | no | `30`, `10` | How long a reset link lasts, and reset requests per 15 minutes per IP |

The client needs `VITE_API_URL` only when the API is on a different domain without a proxy. Leave it empty otherwise.

### Email reminders and password reset

Add the `SMTP_*` and `EMAIL_FROM` values to `server/.env` and restart. For Gmail, turn on 2-step verification, create an App Password at https://myaccount.google.com/apppasswords, and use it as `SMTP_PASS`. Then open **Settings** and use **Send a test email**. The same settings send password reset emails. Without them, local development prints the reset link in the server terminal instead, and production sends nothing, so set them before you deploy. The job runs hourly while the server is awake.

## Tests

```bash
cd server
npm test                      # unit tests, HTTP tests without a database, and the API docs check

# Also run the integration tests against a real MongoDB (this database is wiped each run):
MONGO_URI_TEST=mongodb://127.0.0.1:27017/cadence_test npm test
```

The integration suite covers sign-up, sessions and token rotation, resume uploads and scoring, application CRUD, the board and its ordering, interviews, analytics, settings and reminder emails (it starts a local mail server to read the emails). Databases that lack some MongoDB features (for example FerretDB) can run the suite with `TEST_DB_NO_COLLATION=1` (no case-insensitive sorting) and `TEST_DB_NON_ATOMIC=1` (single-document updates are not atomic). Real MongoDB and Atlas need neither.

## API

The full reference is in [`docs/openapi.yaml`](docs/openapi.yaml). Paste it into https://editor.swagger.io or import it into Postman or Insomnia.

## Deploying

Step-by-step instructions are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md): MongoDB Atlas, Render for the API, Vercel for the website. A `server/Dockerfile` and `docker-compose.yml` are included for running everything in containers.

## Project structure

```
server/src
  config/        environment validation, database connection
  constants/     stages, job types, interview options
  models/        User, Application, Interview, ResumeCheck
  controllers/   auth, application, interview, analytics, resume, settings
  services/      query building, board ordering, analytics, reminders, mail
  services/resume/  file parsing and the ATS scoring rules
  jobs/          hourly reminder job
  middleware/    auth, validation, errors, rate limits
  validators/    Zod schemas
  routes/        one file per resource
server/tests     unit, HTTP and integration tests (with sample resumes in fixtures/)
client/src
  api/           axios instance with silent token refresh, API modules
  components/    shell, forms, board, charts, dialogs
  pages/         Dashboard, Applications, Board, Interviews, Resume checker, Analytics, Settings
  hooks/         stats, dialogs, notices, debounce
docs/            OpenAPI spec, deployment guide, screenshots
```

## Known limitations

- Reminders run inside the API process, so they only go out while the server is awake (see the deployment guide for a free keep-awake monitor).
- Dates are stored as calendar days (UTC), and reminder times follow one server timezone setting rather than a per-person timezone.
- No email verification at sign-up yet, and no "change password" screen for signed-in users (use Forgot password).
- The resume score is an estimate from common ATS checks, not any company's real software, and it favours software resumes. See [docs/RESUME_SCORING.md](docs/RESUME_SCORING.md).
