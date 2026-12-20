# Powerline Machinery Platform (Option B — Vercel + Next.js + PostgreSQL)

New build. The working D1 app stays in the repo root until this app passes the same checks.

## Local setup (reproduce the verified run)

1. Start a local PostgreSQL (data dir in `/tmp`, port 5433; Windows paths quoted):

```sh
PGBIN="/c/Program Files/PostgreSQL/17/bin"
"$PGBIN/initdb" -D /tmp/pg-powerline -U postgres --auth=trust
"$PGBIN/pg_ctl" -D /tmp/pg-powerline -l /tmp/pg-powerline.log -o '-p 5433 -k /tmp -c listen_addresses=127.0.0.1' start
"$PGBIN/psql" -h 127.0.0.1 -p 5433 -U postgres -c 'create database powerline;'
"$PGBIN/psql" -h 127.0.0.1 -p 5433 -U postgres -d powerline -v ON_ERROR_STOP=1 -f db/schema.sql
```

2. Configure env (dev only, never production). `DEV_OWNER_ID` is the dev sign-in stub:

```sh
cp .env.example .env.local
# .env.local:
# DATABASE_URL=postgresql://postgres@127.0.0.1:5433/powerline
# DEV_OWNER_ID=11111111-1111-1111-1111-111111111111
# CRON_SECRET=change-me
```

3. Run:

```sh
bun install
bunx tsc --noEmit
bun run build
bun run start   # or bun run dev
```

4. Verify (each returns what is shown):

```sh
curl localhost:3000/api/health                       # 200 {"ok":true,"database":true}
curl -X POST -H 'Content-Type: application/json' -d '{"title":"Test job"}' localhost:3000/api/work-orders   # 201
curl localhost:3000/api/work-orders                  # the job, step 1
curl -X PATCH -H 'Content-Type: application/json' -d '{"step":5,"status":"closed"}' localhost:3000/api/work-orders/<ID>  # step 5 closed
curl -X PATCH -H 'Content-Type: application/json' -d '{"vatRate":5,"vatRecoverable":true}' localhost:3000/api/settings  # saves VAT
curl localhost:3000/api/settings                     # VAT 5 reloads from DB
```

5. Check in Postgres: `select * from audit_log;` has created/updated/vat_updated rows;
`select * from notifications;` has "New job created".
Isolation: with a non-superuser `powerline_app` role and `app.owner_id` set to another
owner, `select count(*) from work_orders;` returns 0 (superuser bypasses RLS by design).

## Deploy

- Development: local Next.js as above.
- Preview/Production: Vercel project on `vercel-app/`. Set `DATABASE_URL` (managed Postgres,
  e.g. Neon/Supabase), `CRON_SECRET`, and the auth provider keys in Vercel. Do NOT set
  `DEV_OWNER_ID` in production.
- Cron routes (`/api/cron/reminders`, `/api/cron/sla-checks`, `/api/cron/expiry-alerts`)
  are idempotent and require `Authorization: Bearer CRON_SECRET`. Heavy tasks (AI, OCR,
  PDF, Zoho sync, webhook retries) go to the queue, not to request handlers.

## Auth note

`src/lib/auth.ts` reads `DEV_OWNER_ID` as the owner. This is a dev stub only.
Production auth (Supabase/Neon JWT) must replace it at deploy time. RLS uses
`app.owner_id` via the `auth.uid()` shim in `db/schema.sql`; the server sets it per
request (`src/lib/db.ts`, `q()` helper). Never store auth secrets in HRMS tables.
