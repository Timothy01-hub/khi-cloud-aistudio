# Architecture & Feature Status — KHI Offering Management System

## Current State
All core applications, governance layers, Supabase SQL migrations (`schema.sql` through `v12.sql`), Worker API (`src/index.js`), React SPA (`web/src/*`), and test suites (`npm test`, `npm run test:sql`) are implemented and verified.

### Implemented Applications & Roles
- **Member App (`/member/`)**: Sign in / self-registration (with international phone `E.164`, country, preferred language, department selection), self check-in, events & announcements, active engagement banns & confidential leadership objection box, pledge creation, digital & printable giving receipts, yearly statements, and gated online giving gateway.
- **Secretary App (`/secretary/`)**: Physical cash & pledge payment recording, printed receipts, void/edit (with two-step approval above threshold), service attendance management, reports, and granular Admin-delegated powers (subset of grantor Admin privileges with automatic cascade revocation triggers).
- **Admin App (`/admin/`)** & **Super Admin / Mother System (`/superadmin/`)**: Multi-country church hierarchy (`Country -> Centre -> Branch / Fellowship`), multi-currency consolidation (`ZMW` HQ default, `USD`, `ZAR`, etc.), granular Admin privileges (`leaders`, `departments`, `engagements`, `accounts`, `members`, `events`, `programs`, `announcements`, `expenses`, `budgets`, `void`, `attendance`, `reports`, `assets`, `audit`), Church Departments (including `Child Ministries`) with Head/Assistant Head and day-by-day duty rosters, automated 2-day + 30m-prior SMS/email duty reminders, Engagement Banns & Confidential Inbox, Assets v2, Backups, and Branded `KHI` SMS Sender ID.
- **Hidden Developer Console (`/dev/`)**: Invisible to non-developers (`404` for other roles/unauth), PIN/password/OTP gated, per-unit/global feature flag overrides (via `feature_flag_explicit` RPC in `v12.sql`), full CRUD across staff/members/people/units/settings/tables, SMS console, backups, and user impersonation.
- **10-Language Real-Time i18n**: `en`, `bem`, `ny`, `fr`, `pt`, `sw`, `es`, `sn`, `zu`, `ar` across UI, notifications, receipts, and SMS templates.

### Security & Deployment Hardening
- Cloudflare Pages/Workers security headers & CSP in `web/public/_headers`.
- `serveStatic()` path traversal guard and fail-closed production startup (`--prod` requires `SUPABASE_URL` & `SUPABASE_SERVICE_KEY`) in `server.js`.
- Worker origin checks, 6 MiB body cap (`413`), `/api/dev/data` JSON/ID validation, non-leaking upstream database error boundary, and `SECURITY DEFINER` `feature_flag_explicit(text, bigint)` RPC without re-granting `feature_flags` table access.
