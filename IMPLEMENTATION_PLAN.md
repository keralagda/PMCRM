# Powerline Machinery Platform — Remaining Implementation Plan

**Basis:** `plan.md` (H8-HCM v1 phased execution plan) and `Powerline.md` (module discovery spec). **Current state:** `POWERLINE_H8_PROJECT_STATE.md` (verified through 2026-12-20). **Stack:** Next.js 15 App Router + PostgreSQL with RLS in `vercel-app/`. Old D1 app in repo root is preserved (untouched).

**Labels:** V = Verified, D = Derived, I = Inference. Items below are not yet verified unless marked V.

---

## 1. Verified baseline (what already exists)

- **Phase 0 — Audit & Baseline:** V. Gap register, schema plan, Vercel blueprint (`vercel.json`, `next.config.ts`, `.env.example`).
- **Phase 1 — Platform Core & Service/Control:** Mostly V. Unified shell, grouped sidebar, command bar, global search (Ctrl+K), experience level switcher (basic/standard/advanced/architect), dark/light toggle, workspace switcher, 10 dark module routes, `/admin/machines/[id]` machine service control card + QR, staff Scan QR, field staff "My Work" dashboard (14 pages), inspections/troubleshooting/fixes, work logs, evidence, escalations, GPS check-in, meter reading with regression guard, safety hold, customer signature, 5-step job workspace, notifications, profile/activity. Admin guard + RLS verified. Vercel preview config.
- **Phase 2 — Inventory, Procurement & Accounting:** V. Shared stock ledger, trading inventory (serialized anti-double-sale), 4 PO types, 6-stage procurement, goods receipt, service acceptance, 3-way matching, double-entry accounting, job profitability, VAT recoverability, expenses, budgets, supplier scorecards + trends, credit notes, payments + reconciliation, budget forecast, low-stock alerts, due dates + overdue, promised delivery dates, PDFs (PO, invoice, GR, supplier statement). 75 tables, RLS on all.
- **Phase 3 — HRMS & Workforce:** Partial V. Staff profiles, attendance with selfie (basic), overtime (basic, overlap guard), expenses (approve/reject/reimburse), referrals (basic), leave_requests table + staff profile view. Missing pieces listed below.
- **Phase 4 — No-Code Studio, AI & Integrations:** Partial V. Custom fields/forms/pages with versioning + rollback, workflow builder (definitions only, no execution), AI control center (toggles + guardrails, no real AI), API keys, webhooks (HMAC, retries, dead-letter), Zoho (honest Not Connected), CRM import & map (CSV dry-run/execute/rollback), data quality, audit log explorer, zero-state onboarding.
- **Phase 5 — Hardening & Production:** Partial V. RLS/security verified locally, cron routes, health endpoint. Open: hosted deploy, real auth, Blob uploads, PWA icons, 375px pixel test.

---

## 2. Gap register (remaining work)

### A. Platform core / CRM (Phase 1 remainder) — MISSING or IMPROVE

| # | Item | Status | Notes |
|---|------|--------|-------|
| A1 | Leads & opportunities pipeline (stages, probability, expected close, lost reasons) | MISSING | No tables/routes. |
| A2 | Estimates/quotes with approval before chargeable work | MISSING | No table. |
| A3 | Support tickets | MISSING | No table. |
| A4 | Service contracts / AMC (entitlements, exclusions, renewals, SLAs) | MISSING | `coverage_badge` only. |
| A5 | Warranty claims | MISSING | No table. |
| A6 | Test demonstrations, site visits, calls, meetings, follow-up tasks | MISSING | No table. |
| A7 | Competitor info & lost-deal analysis | MISSING | No table. |
| A8 | Sales orders, delivery coordination, customer acceptance & handover | MISSING | No table. |
| A9 | Customer complaints, service history timeline, account health | IMPROVE | Job history exists; no complaint/timeline table. |
| A10 | Contract renewals, warranty expiry, replacement opportunities | IMPROVE | Cron reminders exist; no renewal workflow. |
| A11 | Periodic maintenance planner (calendar + meter based, 30/15/7-day reminders, versioned kits) | IMPROVE | `service_plans`, `maintenance_kits`, `kit_items` exist; no planner UI or scheduled generation. |
| A12 | Long-term job queues (initial docs, milestones, auto weekly/monthly reports) | MISSING | No table/UI. |
| A13 | Customer portal (tenant-scoped) | MISSING | No routes. |
| A14 | Advanced DMS versioned lifecycle UI | IMPROVE | `documents.lifecycle_state`, `version` exist; no transition UI. |
| A15 | Proposal Studio (Gamma-style AI proposals from live data) | MISSING | No code. |
| A16 | Asset lifecycle: warranty/insurance/registration/compliance dates, utilization, lifecycle cost | IMPROVE | `meter_readings`, `coverage_badge` exist; dates/utilization missing. |
| A17 | Resource allocation by competency, availability, location | IMPROVE | `job_assignments` exists; no availability/competency matching. |
| A18 | Third-party expert escalation: subcontractor assignment + internal verification before close | IMPROVE | Escalation table has `assignee`, `verified_by`; no subcontractor directory UI/workflow. |

### B. HRMS & Workforce (Phase 3 remainder) — MISSING or IMPROVE

| # | Item | Status | Notes |
|---|------|--------|-------|
| B1 | Shift management (templates, assignment, swap) | MISSING | `shift_name` field only; no shift table. |
| B2 | Leave request submission (staff side) | DONE | `/api/staff/leave` + `/staff/leave` page (submit + list). V: tsc, build, live submit. |
| B3 | Leave approval (admin side) | DONE | `/api/admin/leave` approve/reject with reason + balance update (migration 008) + approvals inbox UI. V: live approve 2-day leave reduced balance 10→8. |
| B4 | Skills & certifications admin (expiry tracking, verification) | IMPROVE | Stored as JSON on profile; no admin CRUD/expiry alerts beyond cron stub. |
| B5 | Overtime approval & reconciliation (admin) | PARTIAL | Admin approve/reject done (`/api/admin/overtime`, approvals inbox). Reconciliation + payroll handoff still missing. |
| B6 | Payroll handoff (idempotent export) | MISSING | No export endpoint. |
| B7 | Referral reward approval & settlement + reversal handling | DONE | `/api/admin/referral-rewards` approve/settle/reverse with reason, audit, staff notification, referral stage sync (migration 009) + approvals inbox UI. V: live flow + anti-self 403 + override + 409 checks. |
| B8 | Staff activity timeline (admin view) | IMPROVE | Staff profile shows own activity; no admin timeline. |
| B9 | Selfie attendance consent & retention enforcement | IMPROVE | Upload works; consent/retention policy not enforced (expiry cron stub). |
| B10 | Attendance correction request approval | DONE | Staff submit via `/api/staff/attendance` (correction:true) + page form; admin review via `/api/admin/attendance-corrections` approve/reject with reason, audit, notification, resolves punch; approvals inbox section. V: live submit+approve+reject. |
| B11 | Multi-branch / territory / yard support | MISSING | No branch table. |

### C. Accounting & Procurement (Phase 2 remainder) — IMPROVE

| # | Item | Status | Notes |
|---|------|--------|-------|
| C1 | Mixed PO line-level service acceptance | IMPROVE | Mixed PO tracked at PO level; per-line acceptance not implemented. |
| C2 | Budget forecast beyond simple actual vs budget | IMPROVE | `budgetForecast` exists (open PO + payable); no scenario/period projection. |
| C3 | Job revenue recognition (beyond manual post) | IMPROVE | `postRevenue` exists; no auto-recognition rules. |
| C4 | Customer invoices & payment tracking (AR) | MISSING | No customer invoice table (only supplier invoices). |
| C5 | Expense category policies / limits | MISSING | No policy table. |
| C6 | Bank reconciliation (beyond payment toggle) | IMPROVE | `reconciled` flag exists; no statement import/matching. |
| C7 | VAT return / tax filing support | MISSING | No VAT return table. |

### D. No-Code Studio, AI & Integrations (Phase 4 remainder) — MISSING or IMPROVE

| # | Item | Status | Notes |
|---|------|--------|-------|
| D1 | Visual drag-and-drop form/page canvas | IMPROVE | Forms/pages created via API; no canvas UI. |
| D2 | Workflow execution engine | MISSING | Definitions stored; no runner/trigger execution. |
| D3 | AI gateway wiring (real calls) | MISSING | AI control center toggles only; helper is local draft. |
| D4 | Vision defect analysis (photo) | MISSING | No AI call. |
| D5 | Nameplate OCR with mismatch review | MISSING | No AI call. |
| D6 | Receipt OCR (expenses) | MISSING | No AI call. |
| D7 | Voice-to-work-log transcription | MISSING | No AI call. |
| D8 | Guided troubleshooting from manuals/history | MISSING | No AI call. |
| D9 | Rate limiting enforcement on API keys | IMPROVE | `rate_limit` stored; not enforced. |
| D10 | OpenAPI docs | MISSING | No spec file. |
| D11 | Zoho OAuth + sync + reconciliation | MISSING | Honest Not Connected only. |
| D12 | Inbound webhook replay protection + retry scheduling | IMPROVE | Route exists; untested/unwired to queue. |
| D13 | Heavy task queue (QStash/Inngest/Trigger.dev) | MISSING | `/api/health` reports Not Configured; no queue client. |
| D14 | Async PDF generation via queue | MISSING | PDFs generated synchronously. |
| D15 | Custom field impact analysis UI | IMPROVE | Backend impact check exists; UI minimal. |

### E. Production & Hardening (Phase 5 remainder) — MISSING or IMPROVE

| # | Item | Status | Notes |
|---|------|--------|-------|
| E1 | Supabase Auth live (login/logout) | OPEN | Code ready; needs project + creds. |
| E2 | Hosted Postgres (Neon/Supabase) | OPEN | Needs provisioning. |
| E3 | Vercel production deploy | OPEN | Needs creds; do not deploy without user ask. |
| E4 | Vercel Blob real uploads (signed URLs) | OPEN | Metadata-only in dev. |
| E5 | PWA icons (`public/` missing) | MISSING | No `public/` dir. |
| E6 | 375px mobile pixel test | OPEN | Not run. |
| E7 | End-to-end acceptance tests across all roles | OPEN | Manual checks done; no automated suite. |
| E8 | Security/RLS penetration checks | IMPROVE | Local 403 checks done; no pen test. |
| E9 | Migration dry-run on clean DB (new tables) | V (Phase 2) | Repeat for any new migration. |
| E10 | Vercel cron verification in preview | OPEN | Not run. |
| E11 | Health check + structured logging | IMPROVE | `/api/health` exists; logging minimal. |

### F. Conditional / out of scope unless user asks

| # | Item | Status | Notes |
|---|------|--------|-------|
| F1 | Rental & fleet management | CONDITIONAL | Only if business rents equipment. No tables. |
| F2 | Multi-branch/warehouse management | CONDITIONAL | Single-tenant today. |
| F3 | SMS/WhatsApp/Email providers | CONDITIONAL | In-app notifications only; providers gated on creds. |
| F4 | Formal ISO certification claims | OUT OF SCOPE | Reference metadata only. |

---

## 3. Recommended execution order (phases)

### Phase 6 — Production Readiness (blocked on user credentials for hosted parts)

**Goal:** Make the existing platform deployable and verifiable in production.

1. Provision Supabase project + hosted Postgres (user action; needs account).
2. Set Vercel env vars: `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_ID`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`.
3. Run migrations 001–007 on hosted DB; verify 75+ tables + RLS.
4. Deploy to Vercel (preview first); verify `/login` end-to-end with a real user.
5. Wire Vercel Blob signed uploads (`/api/uploads`, `/api/files/[id]`) — replace metadata-only path.
6. Add PWA icons and manifest verification; run 375px pixel test.
7. Verify cron routes in preview with `Authorization: Bearer ${CRON_SECRET}`.
8. Wire AI gateway client (provider-agnostic) behind `AI_GATEWAY_KEYS`; keep manual flows working when absent.

**Acceptance:** `/api/health` returns database true + queue status; real login works; file upload + signed download works; cron returns 200; tsc + build 0.

### Phase 7 — HRMS Completion

**Goal:** Complete Phase 3 workforce management.

1. Shift management: `shifts` table, templates, assignment, admin CRUD, staff view.
2. Leave: staff submit leave (API + page), admin approve/reject with reason, balance update, audit. **(DONE)**
3. Skills & certifications: admin CRUD, expiry tracking, cron alert (replace stub).
4. Overtime: admin approve/reject (wire to approvals) **(DONE)**, reconciliation, payroll handoff export (idempotent).
5. Referrals: admin approve/link to CRM, reward qualification + approval + settlement **(reward approve/settle/reverse DONE)**, reversal on refund/cancellation.
6. Attendance corrections: admin review + approve/reject. **(DONE)**
7. Selfie consent/retention enforcement; staff activity timeline admin view.
8. Multi-branch (optional, conditional).

**Acceptance:** Staff can submit leave/overtime/referral; admin can approve/reject/settle with audit; payroll export idempotent; no finance leak to field staff.

### Phase 8 — CRM & Service Contracts

**Goal:** Complete Phase 1 advanced service/control features.

1. Leads & opportunities: table, pipeline, assignment, follow-up tasks, conversion to customer.
2. Estimates/quotes: create, revise, approve before chargeable work, link to job.
3. Support tickets: create, assign, SLA, resolve.
4. Service contracts / AMC: entitlements, exclusions, renewals, SLA, expiry alerts.
5. Warranty claims: create, verify, resolve.
6. Periodic maintenance planner: generate visits from service plans, 30/15/7 reminders, kit versioning UI.
7. Long-term job queues: milestones, documents, auto weekly/monthly reports.
8. Asset lifecycle dates, utilization, lifecycle cost.
9. Resource allocation by competency/availability/location.
10. Subcontractor directory + escalation verification workflow.
11. Customer portal (basic: view own machines, jobs, reports).

**Acceptance:** Each feature persists, is role-guarded, audited; reminders fire; AMC expiry alerts work.

### Phase 9 — DMS, Proposal Studio & AI

**Goal:** Complete Phase 4 content + AI features.

1. DMS lifecycle transition UI (Draft → Archived) with versioning.
2. Proposal Studio: generate branded multi-page proposals from live customer/machine data.
3. AI gateway client: provider-agnostic calls, fallback, cost/usage logging.
4. Vision defect analysis on evidence photos.
5. Nameplate OCR with side-by-side mismatch review (no auto-overwrite).
6. Receipt OCR for expenses.
7. Voice-to-work-log transcription (draft + save).
8. Guided troubleshooting from approved manuals + asset history.
9. AI guardrails: no payout approval, no safety hold clear, no job close; all outputs badged "AI Suggestion — Verify Before Saving".

**Acceptance:** AI features work when configured; manual flows work when AI is off; all AI actions audited with model version, latency, cost.

### Phase 10 — Integrations & No-Code Execution

**Goal:** Complete Phase 4 integration + automation features.

1. Workflow execution engine: trigger → conditions → actions (notify, create approval, set SLA clock); no bypass of safety/RBAC/approvals.
2. Rate limiting enforcement on API keys (per-key, per-minute).
3. OpenAPI spec generation + docs route.
4. Zoho OAuth2 connect + entity/field mapping + bidirectional sync + reconciliation logs (honest state).
5. Inbound webhook replay protection + queue-based retries.
6. Heavy task queue integration (QStash/Inngest/Trigger.dev) for AI, OCR, PDF, Zoho sync, webhook retries.
7. Async PDF generation via queue.
8. No-Code Studio visual canvas (drag-and-drop forms/pages) + impact analysis UI.
9. Customer invoices & AR payment tracking (accounting gap C4).
10. Bank statement import & matching (C6).
11. VAT return support (C7).

**Acceptance:** Workflows execute on triggers; Zoho shows connected state only with valid creds; queue processes heavy tasks within timeout; rate limits enforced.

### Phase 11 — Final Hardening & Zero-State Verification

**Goal:** Phase 5 completion.

1. End-to-end acceptance tests across all roles (admin, field staff, accountant, hr).
2. Security/RLS penetration checks (cross-tenant, field-staff finance access).
3. Clean-org zero-state boot verification on new migrations.
4. Migration dry-run documented.
5. Performance check on heavy queries (dashboard, scorecards, trends).
6. 375px/1280px viewport verification for all pages.
7. Vercel production cutover (only after user approval).

**Acceptance:** All checklist items in plan.md §5 pass; no hardcoded fake KPIs; audit log captures every admin change.

---

## 4. Dependency notes

- Phase 6 (hosted infra) unblocks real auth, Blob, cron verification but is not required for local feature work (Phases 7–10 can proceed locally).
- Phase 7 (HRMS) depends on existing staff/attendance/overtime/referral tables (done).
- Phase 8 (CRM) depends on customers/machines/work_orders (done).
- Phase 9 (AI) depends on AI gateway client (Phase 6 item 8) but can be stubbed locally.
- Phase 10 (integrations) depends on queue (Phase 6 item 13) and Zoho creds (user).
- Phase 11 depends on all prior phases.

## 5. What I will not do without user input

- Provision Supabase/Vercel/Neon accounts or deploy (needs user credentials and explicit approval).
- Choose a queue provider (QStash vs Inngest vs Trigger.dev) — recommend based on Vercel fit; user decides.
- Add rental/fleet module (conditional on business model confirmation).
- Add SMS/WhatsApp/Email providers (needs provider creds).

## 6. Immediate next step (recommended)

Start with **Phase 7 (HRMS Completion)** locally, since it has no external dependencies and closes the largest verified gap (Phase 3 is only ~40% done). First task: leave request submission + admin approval, then overtime admin approval wired to approvals table. Then proceed to Phase 8.

---

*Generated from plan.md, Powerline.md, and POWERLINE_H8_PROJECT_STATE.md (verified state through 2026-12-20).*
