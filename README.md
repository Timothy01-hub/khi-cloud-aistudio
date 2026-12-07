# KHI Church Offering Management System

Multi-country, multi-currency, 10-language church offering, attendance, pledge, department roster, governance, and reporting platform built with React + Vite, Cloudflare Workers (`src/index.js`), and Supabase Postgres (`supabase/*.sql`).

## 1. Database Setup (Supabase)
1. Create a Supabase project (choose the region closest to your primary congregation).
2. Open **Supabase -> SQL Editor** and execute each migration file **once in the exact order** listed in `supabase/RUN-ORDER.txt`:
   - Core: `schema.sql` -> `auth.sql` -> `birthdays.sql` -> `departments.sql` -> `staff.sql` -> `hierarchy.sql` -> `dev.sql`
   - Feature & security migrations: `v2.sql` -> `v3.sql` -> `v4.sql` -> `v5.sql` -> `v6.sql` -> `v7.sql` -> `v8.sql` -> `v9.sql` -> `v10.sql` -> `v11.sql` -> `v12.sql`
3. Optional clean slate reset: run `supabase/reset_empty.sql` if you want all sample units, members, and records cleared while keeping the root Super Admin & Developer login accounts.
4. Copy your Project URL, `anon` key, `service_role` key, and JWT secret from **Settings -> API**.

## 2. Local Development & From-Scratch Testing
1. Install Node.js 22+ and run `npm install`.
2. Copy `.env.example` to `.env` (for `node server.js` / Vite) or `.dev.vars.example` to `.dev.vars` (for `wrangler dev`), and fill in the 17 environment variables.
3. Run the automated verification suites:
   - `npm test` — Worker smoke tests, SSR checks, RBAC rules, UI flows (Member/Secretary/Admin/Super Admin/Dev), i18n, and module gating
   - `npm run test:sql` — Full Postgres (PGlite) schema, constraint, trigger, RPC, and RLS verification (`sql.mjs` + `sql-dev.mjs` + `sql-v8..v12.mjs`)
4. Start the local dev server: `npm run dev` (listens on `http://0.0.0.0:3000`).
   - When `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` are not configured, dev mode starts with an **empty in-memory database** (only root `super` / `demo1234` and developer `timothy` / `demo1234` exist so you can create units, admins, secretaries, and members from scratch). Set `KHI_SEED_DEMO=1` if you want sample fixtures preloaded.

## 3. Production & Cloudflare Workers Deployment
1. Set `SUPABASE_URL` in `wrangler.toml` (must not remain `https://YOUR-PROJECT.supabase.co`).
2. Configure secrets via Wrangler (never commit secrets):
   - `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`, `SESSION_SECRET`, `DEV_PIN`, `PROXYCHECK_KEY`, `AT_USERNAME`, `AT_API_KEY`, `RESEND_API_KEY`
3. Build and deploy: `npm run build && npm run deploy` (CI runs `npm ci`, verifies `wrangler.toml`, runs `npm test` and `npm run test:sql`, then builds and deploys).
4. Note: `npm start` (`node server.js --prod`) refuses to start unless `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` are configured.
