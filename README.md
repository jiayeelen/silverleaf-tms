# Training Management System

An employee training management system for a healthcare organisation. Staff apply for courses, and each application goes through an approval workflow (employee → reporting officer → head of department → confirmed). HR then records attendance, keeps certificates and tracks mandatory compliance, spending and reports.

All people and organisations in the demo data are **fictional** ("Silverleaf General Hospital").

## Features

| Area | What it does |
| --- | --- |
| Roles | Employee, Reporting Officer (RO), Head of Department (HOD) and HR Administrator. Roles add up: everyone is an employee; you are an RO if someone reports to you; you are an HOD if a department names you; HR is a flag on the employee. |
| Courses | Catalogue with search, filters and a month calendar. HR creates, edits, publishes and cancels courses, sets target departments and job roles, and links mandatory courses to a requirement. |
| Workflow | Apply → RO approval (manpower) → HOD approval (budget) → confirmed. Blocks overlapping training, duplicate applications and missing deadlines. A seat is held from the moment of applying, so courses are never overbooked, even with simultaneous applications (row locks in Postgres). If an RO rejects, the HOD never sees it. A full course puts people on a waiting list, and the waiting list moves first come, first served whenever a seat frees up. Every step is stored with time, person and comment. |
| Withdrawals | Employees can withdraw freely while pending or waitlisted, and until N days before the start once approved (setting, default 7). After that only HR can withdraw them, optionally recording a cancellation charge. |
| Attendance and records | Bulk attendance per course (attended, absent, incomplete) with actual hours. Certificate PDFs (5 MB max) go to a private storage bucket, and downloads use short-lived signed links. Issue and expiry dates are recorded. Corrections need a reason and are audited. HR can add external training records. |
| Compliance | Mandatory requirements by department, job role or designation, with status (completed, pending, expiring, expired) and percentages by employee and department. Reminders and exports are included. |
| Budget | Annual budget per department, approved cost, actual spend net of grants, remaining budget, invoices, payment status and cancellation charges. Duplicate invoices and double-counted course fees are blocked. An HOD who approves over budget must give a justification, which is logged. |
| Dashboards | Personal dashboard for every employee. HR dashboard with date and department filters and charts. HOD department page. RO team schedule. |
| Reports | Excel, CSV and PDF exports. CSV and Excel are protected against formula injection. |
| Notifications | An in-app notification centre. Email via Resend is **optional**, and each notification shows its real email outcome (sent, failed, or not sent because email is not set up). Successful delivery is never faked. |
| Reminders | Pending approvals, upcoming training, expiring certificates (default 60 days ahead) and mandatory training due. They run daily via Vercel Cron or on demand from Settings, and are never sent twice. |
| Security | Supabase Auth. Row-level security on every table. All workflow changes go through `SECURITY DEFINER` database functions that recheck permissions and business rules. An audit log records every change to master data. Temporary passwords must be changed at first sign-in, and deactivated staff are signed out. |

## Tech stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Base UI), Supabase (Postgres, Auth, Storage), Recharts, ExcelJS, jsPDF. Hosted on Vercel.

## Project layout

```
supabase/migrations/   0001 schema · 0002 security (RLS, grants, audit) · 0003 workflow functions · 0004 reporting
scripts/db.mts         migrate / seed / reseed (uses SUPABASE_DB_URL)
scripts/demo-data.mts  fictional demo organisation
tests/db/              workflow, permission and seed tests (run on PGlite: no database needed)
src/app/               pages: (app) signed-in area, admin/* for HR, api/* for exports, certificates and cron
src/lib/               auth, Supabase clients, formatting, validation schemas, reports
```

## Set up

### 1. Requirements

- Node.js 20 or newer
- A Supabase project (free tier is enough). Choose the Singapore region for Asia/Singapore users.

### 2. Install

```powershell
npm install
```

### 3. Environment variables

Copy `.env.example` to `.env.local` and fill in the values. **Never commit `.env.local` or paste keys into chats, issues or screenshots.**

| Variable | Where it comes from | Needed for |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | everything |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API keys → publishable (or legacy anon) key | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API keys → secret (or legacy service_role) key. **Server only.** | creating sign-ins, resetting passwords, email delivery, cron |
| `SUPABASE_DB_URL` | Supabase → Connect → Session pooler connection string | `db:migrate` and `db:seed` only (not needed on Vercel) |
| `DEMO_MODE` | `true` or `false` | one-click demo sign-in buttons on the login page |
| `DEMO_PASSWORD` | generated by `npm run db:seed` if empty | demo sign-in |
| `RESEND_API_KEY`, `EMAIL_FROM` | resend.com (optional) | sending email |
| `EMAIL_TEST_RECIPIENT` | optional | send every email to one test inbox |
| `CRON_SECRET` | any long random string | protects `/api/cron/reminders` |
| `NEXT_PUBLIC_SITE_URL` | your site URL | links in emails |

### 4. Create the database and demo data

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

`db:seed` creates four demo sign-ins and about 40 fictional employees, 14 courses, applications in every state, training records, budgets and expenditure. `npm run db:reseed` wipes the data and seeds it again.

Demo accounts (password in `DEMO_PASSWORD`, or use the demo buttons on the login page):

| Email | Person | Sees |
| --- | --- | --- |
| demo.employee@example.com | Aisha Rahman, Staff Nurse | employee view |
| demo.ro@example.com | Daniel Koh, Nurse Manager | reporting officer view |
| demo.hod@example.com | Margaret Lim, Director of Nursing | head of department view |
| demo.hr@example.com | Priya Nair, HR Manager | HR administrator view |

### 5. Recommended Supabase settings

- **Authentication → Sign In / Providers → Email:** turn off "Allow new users to sign up". Only HR creates sign-ins.
- **Authentication → URL Configuration:** set the Site URL to your deployed URL.
- Storage bucket `certificates` is created by the migrations as **private** (PDF only, 5 MB).

### 6. Run

```powershell
npm run dev
```

Open http://localhost:3000.

## Checks

```powershell
npm run test:db
```

```powershell
npm run typecheck
```

```powershell
npm run lint
```

```powershell
npm run build
```

`test:db` runs every migration on an in-memory Postgres (PGlite) and tests the workflow rules, waiting list, budget checks, row-level security and the seed data. No Supabase project is needed for it.

## Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, **Add New → Project**, import the repository (framework is detected as Next.js).
3. Add the environment variables above under **Settings → Environment Variables** (not `SUPABASE_DB_URL`). Set `DEMO_MODE=false` unless it is a demo.
4. Deploy. `vercel.json` schedules the daily reminder job at 08:00 Singapore time. Vercel sends `CRON_SECRET` automatically.

## Data protection notes

- Employees see only their own records. ROs see their direct reports, HODs see their departments, and HR sees everything. This is enforced in the database (row-level security), not only in the UI.
- Colleagues' names are shared through a narrow directory function, without contact details.
- Exports and certificate downloads check permissions on the server, and responses are `no-store`.
- Use fictional data in demos. Before storing real staff data, review your organisation's data protection obligations (for example Singapore's PDPA), retention rules and access policies.
