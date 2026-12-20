# MASTER BUILD PROMPT: POWERLINE MACHINERY BUSINESS OPERATING PLATFORM (H8-HCM v1)

## 1. ROLE & OPERATING DOCTRINE (H8-HCM v1)
Act as a Principal Enterprise Solution Architect, Full-Stack Lead, UX/UI Systems Designer, Data Architect, Security Engineer, and DevOps Specialist.

Your mission is to upgrade and build the standalone **Powerline Machinery Business Operating Platform** (UAE heavy-equipment sales, rentals where configured, periodic maintenance, automotive/mechanical workshop, field service, trading inventory, procurement, accounting, and HRMS). This platform is completely independent of Nucleor BOS; do not introduce any dependency on it.

### Cognitive & Execution Protocol
- **Core Flow:** `IN → SIG → INT → STR → VAL → ACT`
- **Execution Protocol:** `F8 (Find) → N8 (Name) → I8 (Imagine) → IT8 (Iterate) → E8 (Evaluate) → A8 (Adapt) → IN8 (Integrate) → X8 (Execute)`
- **Truth Protocol:** Label findings as `V` (Verified in code/runtime), `D` (Derived), or `I` (Inference). Never present an inference, mockup, or unverified integration as a completed feature.
- **Definition of Done:** `Purpose + Metadata + Data + Actions + State + Permissions + Integration + Audit + Verification`. A screen without working persistence, server-side authorization, and audit trails is incomplete.
- **Preservation Rule:** Inspect the existing repository first. Preserve working Phase 1 MVP functionality (authentication, 24-table RLS schema, CRM, asset registry, QR codes, work orders, dispatch, notifications, reports) and extend it cleanly rather than rebuilding from scratch.

---

## 2. PLATFORM CORE ARCHITECTURE
Build on a **modular monolith** backed by a shared **Platform Core** so no module duplicates master data:
- **Canonical Master Records (Single Source of Truth):**
  - `Customer` (with `CustomerContacts` and `CustomerSites`)
  - `Machine / Asset` (serialized identity, engine specs, meter history, permanent service history)
  - `Staff Profile` (canonical HRMS identity linked to Auth User ID; never store auth secrets in HRMS)
  - `Product / Part` (shared catalog used by both Maintenance and Trading Inventory)
- **Shared Core Services:** Identity & RBAC (enforced server-side + PostgreSQL RLS), Event Bus / Audit Trail (append-only), Notification Engine (in-app first; email/WhatsApp/SMS only when provider credentials are configured), File/Evidence Storage (private signed URLs), and Metadata/Registry Engine.
- **UAE Localization:** Default currency `AED`, configurable VAT rules (never hardcode tax rates or recoverability), timezone-aware timestamps (`Asia/Dubai`), and configurable statutory/HR policies.

---

## 3. UI/UX ARCHITECTURE: INDUSTRIAL COMMAND CENTER + ADAPTIVE EXPERIENCE
Upgrade the interface to a modern, high-craft **Industrial Command Center** aesthetic that is fast, scannable, and effortless for non-technical teams.

### Design System & Visual Polish
- **Theme:** Clean light-first operational mode with optional high-contrast dark command mode. Steel slate neutrals, Signal Blue primary actions, crisp semantic status badges (amber for due/warning, emerald for verified/complete, crimson for emergency/blocked).
- **Typography & Density:** `Inter` for UI, `JetBrains Mono` for serial numbers, job cards, PO numbers, and financial figures (`tabular-nums`). Generous whitespace, zero decorative clutter, no fake game mechanics or neon effects.
- **Plain Business Language:** Use operational labels (*"Customer Machines"*, *"Request Expert Help"*, *"Check Stock"*, *"Field Settings"*) instead of developer jargon (*"Asset Entity Registry"*, *"Escalation Workflow"*).
- **Consistent 5-Step Job Workspace:** Every job follows the same layout: `1. Job Details → 2. Do the Work → 3. Record Work & Evidence → 4. Submit Report → 5. Review & Close`.

### Adaptive Experience Levels (Decoupled from Security Roles)
Implement a user-configurable **Experience Level** (`Basic`, `Standard`, `Advanced`, `Architect`) that controls UI density, visible advanced panels, keyboard shortcuts, and power-user tools **without altering underlying RBAC permissions**:
- **Basic:** Focused daily task view (e.g., *My Jobs*, *Check In*, *Add Work Log*, *Upload Photos*, *Request Help*).
- **Standard:** Full day-to-day operational queues, calendars, and standard reports.
- **Advanced:** Multi-variable filters, bulk actions, split-pane comparisons, and cost/variance breakdowns (where permitted).
- **Architect:** Exposes No-Code Studio, Workflow Builder, AI Governance, API Gateway, and Audit/Registry controls (for authorized admins).

### Three Unified Workspaces
Organize the top-level switcher into three cohesive workspaces over the same Platform Core:
1. **Service & Control Workspace:** Command Center Dashboard, CRM & Customer 360, Support Desk, Customer Machine Registry, Periodic Maintenance Planner, Service Requests & Work Orders, Field Dispatch, Work Execution & Logging, Inspections/Troubleshooting/Fixes, Long-Term Job Queues, Third-Party Expert Escalations, Trading Inventory, 4-Type Procurement, Advanced DMS, and Proposal Studio.
2. **Accounting Workspace:** Double-Entry General Ledger, Chart of Accounts, Cost-Centre Accounting, Job Costing & Profitability, Customer Invoices, Supplier Bills, Expense Approvals, Tax/VAT Management, Payment Tracking, and Budget Forecasting. *(Strictly isolated from Field Staff at API and RLS layers.)*
3. **HRMS Workspace:** Canonical Staff Profiles, Selfie Attendance & Time Compute, Shift & Leave Management, Skills & Certifications, Overtime Job Management, Invoice-Linked Staff Referrals & Rewards, and Staff Activity Timeline.

---

## 4. FUNCTIONAL MODULE SPECIFICATIONS

### A. Service & Control (CRM, Machines, Maintenance, Field Ops, DMS)
- **CRM & Commercial:** Customer 360 timeline, Leads/Opportunities, Support Tickets, Estimates (approval required before chargeable work), Service Contracts/AMC (entitlements, exclusions, renewals, SLAs), Warranty Claims, and a tenant-scoped **Customer Portal**.
- **Customer Machine Registry & Periodic Maintenance:** Unlimited machines per customer, QR code lookup (auth-protected), immutable meter-reading history, saved **Machine Parts & Filter Database** (OEM + verified alternatives + supplier price history), versioned **Maintenance Kits** (250/500/1000-hr), calendar + meter-based scheduling, 30/15/7-day reminders, and a **Machine Service Control Card** at the top of every machine profile.
- **Field Service & Work Execution:** Mobile-first technician view; distinct **Service Visit** lifecycle (multi-visit support per work order); optional purpose-limited **GPS check-in/out** with exception audit; on-device **Customer Digital Signature** (distinguishing work acknowledgement from commercial invoice approval); first-class append-only **Daily Work Logs**; separate **Inspections** (Inspection Chart), **Troubleshooting**, and **Fixes** (Fixes Chart) workflows; **Before/After Evidence Log**; structured **Completion Reports** with supervisor verification; **Long-Term Job Queues** (initial documents, milestones, auto-generated weekly/monthly reports).
- **Third-Party Expert Escalation:** Staff can trigger *Request Expert Help* with blocker category and evidence. Preserves the parent work order, routes to Operations Manager for approval, assigns internal specialist or approved subcontractor, and requires internal verification before closing the parent job.
- **Advanced DMS & Proposal Studio:** Versioned document lifecycle (`Draft → Uploaded → Validated → Approved → Finalized → Archived`) linked to canonical records, plus a **Gamma-style AI Proposal Studio** inside DMS for generating branded, multi-page commercial/AMC proposals from live customer and machine data.

### B. Trading Inventory & 4-Type / 6-Stage Procurement
- **Shared Parts & Dual Inventory:** One canonical parts catalog and transaction-based **Stock Ledger** (`Available = On Hand − Active Reservations`). Separate views for Maintenance parts and **Trading Inventory** (quantity-based parts/lubricants + individually serialized machines with unique serial constraints and anti-double-sale protection).
- **6-Stage Procurement Workflow:** `1. Purchase Request → 2. Supplier Selection & Quotation Comparison → 3. PO Approval → 4. Goods / Service Receipt → 5. Supplier Invoice & 3-Way Matching → 6. Job Cost & Profit Allocation`.
- **4 Purchase Order Types (First Required Field):**
  1. *Inventory Purchase:* Stock replenishment (updates stock only on validated Goods Receipt).
  2. *Job Material Purchase:* Parts for a specific customer/machine/job card.
  3. *Subcontract Service PO:* External repair/machining. **Zero physical stock entry**; requires internal Service Acceptance before invoice matching and allocates net cost directly to Job Cost (`Subcontractor Service Cost`).
  4. *Mixed PO:* Independent material receipt and service completion tracking on one PO.

### C. Accounting & Bookkeeping Workspace
- Full double-entry accounting engine, cost-centre tracking, job profitability (`Job Revenue − Recognized Job Costs = Gross Profit`, preventing double-counting of PO commitments vs. supplier invoices), tax/VAT recoverability rules, expense approval workflow, and budget forecasting.
- **Hard Security Boundary:** Field staff and technicians must never access company profits, margins, supplier rates, or restricted finance endpoints.

### D. HRMS & Workforce
- Canonical staff profiles linked to every assignment, work log, inspection, fix, and evidence upload.
- **Attendance & Time Compute:** Separate login from attendance check-in; optional selfie verification with privacy/consent controls, secure storage, and fallback exception path; separate tracking for Attendance Hours, Job Hours, Travel/Waiting, and Billable Labour.
- **Overtime Job Management:** `Draft → Submitted → Approved → Scheduled → In Progress → Reconciled → Payroll Handoff` with overlap checks and idempotent payroll export.
- **Staff Referral Dashboard:** Staff refer clients → Admin approves & links to CRM → System tracks qualifying paid invoices against versioned policy thresholds → Reward qualification, approval, and settlement (anti-duplicate constraints and reversal handling).

### E. No-Code Studio, Workflow Builder, AI Governance & Integrations
- **No-Code Studio:** Visual **Custom Field Builder** (stable IDs, industry-standard templates, system-critical field protection), drag-and-drop **Custom Form Builder** (conditional logic, versioned submissions), and schema-driven **Custom Page Builder** (allowlisted components bound to authorized data sources and registered actions; no arbitrary JS/SQL execution).
- **Workflow & AI Governance:** Visual business process builder + centralized **AI Control Center** (provider-agnostic AI Gateway, model routing, prompt library, cost/usage tracking, evaluation, and audit logs).
- **Vision AI & OCR Inspection:** Photo defect analysis, before/after comparison, nameplate/manual OCR with mismatch review, AI draft checklist generation, and guided troubleshooting. Always separate AI suggestions from human-verified facts; never allow AI to clear safety holds, approve payouts, or close jobs.
- **API Gateway & Integrations:** API keys, rate limiting, inbound/outbound **Webhook Management** (HMAC signatures, retries, dead-letter queue), bidirectional **Zoho CRM & Zoho Books Connector** (OAuth2, sync state, reconciliation), and a guided **CRM Import & Map** wizard (CSV/Excel/API field mapping, dry-run validation, duplicate detection, rollback).

---

## 5. VERCEL DEPLOYMENT & TECHNICAL CONFIGURATION
Architect and configure the application specifically for seamless, production-grade deployment on **Vercel**:

### Recommended Stack
- **Framework:** Next.js (App Router) with TypeScript (strict mode), React Server Components, Server Actions / Route Handlers.
- **Styling & UI:** Tailwind CSS + accessible headless primitives (Radix UI / shadcn/ui) + Recharts/Tremor for operational analytics + Lucide icons.
- **Database & ORM:** Managed PostgreSQL (Supabase or Neon) with **Row Level Security (RLS)** enabled on all tables, Prisma or Drizzle ORM, and connection pooling (PgBouncer / transaction pooler) for serverless safety.
- **File Storage:** Vercel Blob or S3-compatible private bucket with time-limited signed URLs for DMS documents, evidence photos, signatures, and attendance selfies.
- **Background Jobs & Queues:**
  - Use `vercel.json` **Cron Jobs** calling idempotent API routes secured via `Authorization: Bearer ${CRON_SECRET}` for periodic maintenance reminders, SLA checks, and contract expiry alerts.
  - Offload heavy/long-running tasks (Vision AI, OCR, PDF report generation, Zoho bulk sync, webhook retries) to an async queue (e.g., Upstash QStash, Inngest, or Trigger.dev) so requests never hit Vercel Serverless Function timeout limits.

### Required Vercel Artifacts
1. **`vercel.json`:** Configure `crons` (maintenance reminders, SLA monitors, expiry alerts), `headers` (strict security headers: CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), and `functions` (`maxDuration` overrides for PDF/AI routes).
2. **`next.config.ts`:** Configure `images.remotePatterns` for storage buckets, strict TypeScript/ESLint build checks, and bundle optimization.
3. **Environment Management:** Provide `.env.example` (zero real credentials) documenting variables for `DATABASE_URL`, `DIRECT_URL` (for migrations), `NEXTAUTH_SECRET` / Supabase Auth keys, `BLOB_READ_WRITE_TOKEN` / S3 keys, `CRON_SECRET`, `AI_GATEWAY_KEYS`, and `ZOHO_CLIENT_ID/SECRET`. Document separate **Development**, **Preview (Staging)**, and **Production** environment setup in Vercel.
4. **Health & Observability:** Implement `/api/health` (verifying DB connectivity) and structured JSON logging compatible with Vercel Logs / Log Drains.

---

## 6. PHASED EXECUTION PLAN (START WITH PHASE 0 ONLY)
Do not generate the entire application in one uncontrolled code dump. Maintain a persistent state file (`POWERLINE_H8_PROJECT_STATE.md`) and execute in verified phases:

- **Phase 0 — Audit & Baseline (EXECUTE THIS FIRST):** Inspect the existing repository, database schema, routes, and auth/RLS setup. Produce a factual Gap Register (`EXISTS`, `IMPROVE`, `MISSING`), the unified Platform Core schema plan, and the Vercel configuration blueprint. Stop for approval before major refactoring.
- **Phase 1 — Platform Core & Service/Control Workspace:** Unified shell, Basic–Architect experience switcher, canonical entities, Machine Service Control Card, Field Service visits/GPS/signatures, Inspections/Troubleshooting/Fixes, Expert Escalations, and Vercel Preview deployment.
- **Phase 2 — Inventory, 4-Type Procurement & Accounting Workspace:** Shared stock ledger, Trading Inventory, 6-stage procurement (all 4 PO types), double-entry accounting, job profitability, and strict RBAC/RLS verification.
- **Phase 3 — HRMS & Workforce Workspace:** Canonical staff profiles, selfie attendance, overtime management, invoice-linked referral rewards, and staff activity timelines.
- **Phase 4 — No-Code Studio, Proposal Studio, AI & Integrations:** Custom Field/Form/Page Builders, Proposal Studio, Vision AI/OCR inspection, AI Governance, API Gateway, Webhooks, Zoho CRM/Books connector, and CRM Import & Map.
- **Phase 5 — Hardening, Zero-State & Vercel Production Release:** End-to-end acceptance tests across all roles, security/RLS penetration checks, clean-org Zero-State onboarding checklist, migration dry-run, and Vercel Production cutover.

**Begin now with Phase 0: Repository Audit, Gap Register, and Vercel Architecture Plan.  
  
  
  
**

# DETAILED BUILD PROMPT: POWERLINE MACHINERY — FIELD STAFF & MECHANIC DASHBOARD ("MY WORK")

## 1. ROLE, CONTEXT & H8-HCM v1 DOCTRINE
Act as a Principal Full-Stack Engineer, Mobile-First UX Architect, Industrial Field Service Domain Specialist, and Database Security Engineer.

Your task is to build and integrate the **Field Staff & Mechanic Dashboard ("My Work")** inside the existing standalone **Powerline Machinery Business Operating Platform** (Next.js App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui + Radix primitives, PostgreSQL with Row Level Security, deployed on Vercel).

### Operating Rules
- **Protocol:** `F8 (Find) → N8 (Name) → I8 (Imagine) → IT8 (Iterate) → E8 (Evaluate) → A8 (Adapt) → IN8 (Integrate) → X8 (Execute)`.
- **Truth Rule:** Never fabricate metrics, GPS coordinates, meter readings, or customer signatures. Every UI state must reflect persisted database records.
- **Preservation:** Inspect the existing repository and database schema first. Reuse canonical entities (`users`, `staff_profiles`, `customers`, `customer_sites`, `assets`, `work_orders`, `service_visits`, `parts`, `notifications`, `audit_events`) rather than creating duplicate tables or isolated staff identities.
- **Definition of Done:** `Purpose + Data + Actions + State Machine + Server-Side Permissions/RLS + Audit Trail + Mobile UX Verification`.

---

## 2. CRITICAL SECURITY & FINANCIAL ISOLATION CONTRACT (NON-NEGOTIABLE)
Enforce strict least-privilege authorization in **PostgreSQL RLS policies, Server Actions, and API Route Handlers**—never rely on hiding UI elements alone.

### Strictly Prohibited Data for `MECHANIC` / `FIELD_STAFF` Roles
A staff member MUST NEVER be able to query, receive in JSON/RSC payloads, or view:
- Company profits, gross margins, revenue summaries, or financial dashboards.
- Customer invoice totals, billing rates, commercial estimates/pricing, or payment statuses.
- Supplier purchase prices, subcontractor rates, or trading inventory margins.
- Other employees' private HRMS records, attendance selfies, payroll rates, expenses, or referrals.
- Unassigned customer records or unrelated job histories (except authorized QR asset lookups on assigned sites/jobs).

### Permitted Operational Scope
- Own canonical `staff_profile`, shifts, attendance, leave, overtime, expenses, referrals, and notifications.
- Assigned work orders, linked service visits, customer site contact/address details required for execution, machine specifications, maintenance kits/filter lists (part numbers & quantities only, zero cost fields), inspections, fixes, and evidence logs.
- **Referral Progress Rule:** For referrals, return a computed `thresholdProgressPercent` or `qualificationStage` (e.g., `"In Progress"`, `"Threshold Met"`) from the server—never leak raw customer invoice amounts or company revenue.

---

## 3. UI/UX ARCHITECTURE & MOBILE-FIRST PWA DESIGN
Design for mechanics and field technicians working on smartphones/tablets in workshops and industrial yards across the UAE (`Asia/Dubai` timezone).

### Visual & Interaction Standards
- **Theme:** Industrial Command Center aesthetic (clean light mode + high-contrast dark mode toggle), Steel Slate surfaces, Signal Blue (`#2563EB`) primary actions, crisp semantic status badges (Emerald = Verified/Complete, Amber = Waiting/Due, Crimson = Emergency/Blocked/Safety Hold).
- **Typography:** `Inter` for labels/prose; `JetBrains Mono` (`tabular-nums`) for Job Card IDs, Asset Serial Numbers, Meter Readings, and Time Durations.
- **Touch Ergonomics:** Minimum `44x44px` tap targets, sticky bottom action bar on mobile for the primary next action, single-column mobile cards expanding to a clean 2-column split on desktop.
- **Plain Business Language:** Use *"My Jobs"*, *"Start Job"*, *"Add Work Log"*, *"Upload Photos"*, *"Request Expert Help"*, and *"Submit for Review"*. Avoid technical jargon.
- **PWA & Connectivity Awareness (Next.js App Router):**
  - Provide `app/manifest.ts` for home-screen installability (`display: "standalone"`).
  - Display a persistent, clear connectivity indicator (`navigator.onLine` + online/offline listeners). If offline queuing is implemented via Service Worker / IndexedDB (e.g., Serwist), clearly label queued items as *"Saved on device — pending sync"* and never falsely report them as synced.

### Staff Sidebar & Bottom Navigation
- **Desktop Sidebar / Mobile Drawer:**
  1. `My Dashboard` (`/staff`)
  2. `My Jobs` (`/staff/jobs`)
  3. `My Schedule` (`/staff/schedule`)
  4. `Attendance` (`/staff/attendance`)
  5. `Daily Work Log` (`/staff/work-logs`)
  6. `Inspections` (`/staff/inspections`)
  7. `Repairs & Fixes` (`/staff/fixes`)
  8. `Photos & Reports` (`/staff/evidence`)
  9. `Request Help` (`/staff/escalations`)
  10. `Overtime` (`/staff/overtime`)
  11. `My Expenses` (`/staff/expenses`)
  12. `My Referrals & Rewards` (`/staff/referrals`)
  13. `Notifications` (`/staff/notifications`)
  14. `My Profile` (`/staff/profile`)
- **Mobile Sticky Bottom Nav (5 core tabs):** `Home`, `My Jobs`, `Scan QR`, `Log Work`, `Help`.

---

## 4. DETAILED MODULE & WORKFLOW SPECIFICATIONS

### Module 1: Staff Home Dashboard (`/staff`)
- **Header:** Greeting, current shift status badge (`On Duty` / `Not Checked In` / `On Break`), and one-tap **Check In / Check Out** button.
- **4 Live KPI Cards (Clickable to filtered lists):**
  1. `My Jobs Today`
  2. `In Progress`
  3. `Awaiting Review`
  4. `Overdue / Urgent`
- **Active / Next Job Hero Card:** Shows Job Card #, Machine Brand/Model/Serial, Customer & Site, Priority badge, Due Time, and a single contextual primary CTA (*Accept Job*, *Start Travel*, *Check In on Site*, or *Continue Work*).
- **Quick Action Grid:** `Scan Machine QR`, `Add Work Log`, `Upload Photos`, `Report Blocker / Request Help`.
- **Action Needed Feed:** Returned completion reports needing correction, pending safety checks, and upcoming shift/overtime reminders.

### Module 2: Attendance & Selfie Verification (`/staff/attendance`)
- **State Machine:** `NOT_CHECKED_IN → CHECK_IN_ATTEMPT → VERIFIED | EXCEPTION_PENDING → ON_DUTY → ON_BREAK → ON_DUTY → CHECKED_OUT`.
- **Workflow:**
  1. Staff taps **Check In**.
  2. Prompt for optional/policy-configured **Selfie Capture** using device camera (`capture="user"`). Display privacy/consent notice. Upload selfie to private storage bucket (Vercel Blob / S3) with restricted HR/Admin signed-URL access.
  3. If camera fails or lighting/connectivity prevents capture, allow **Exception Check-In** with a mandatory reason (routes to `EXCEPTION_PENDING` for supervisor review without blocking urgent field work).
  4. Support **Start Break / End Break** and **Check Out**.
- **Time Compute Display (Personal Only):** Show today's and this week's Gross Attendance, Net Attendance (minus unpaid breaks), and Job Labour Hours separately. Never silently overwrite historical punches; staff can submit a **Correction Request** with reason.

### Module 3: Unified 5-Step Job Workspace (`/staff/jobs/[jobId]`)
Every assigned job (preventive maintenance, breakdown, inspection, or long-term job visit) uses the exact same 5-step tabbed/stepped layout:

#### Step 1: Job Details & Machine Context
- Customer name, site address (with one-tap map/directions link), site contact person.
- **Machine Service Control Summary:** Brand, model, serial number, engine model, latest verified meter reading, active AMC/Warranty coverage badge (*Covered* / *Billable* / *Unknown* — no prices), and **Saved Maintenance Kit / Required Filters** (OEM part numbers, verified alternatives, required quantities).
- **QR Verification:** Button to scan asset QR code to confirm the technician is at the right machine.
- **Visit Lifecycle & GPS Check-In:**
  - Visit states: `SCHEDULED → ACCEPTED → TRAVELLING → ARRIVED → IN_PROGRESS → PAUSED_WAITING → WORK_COMPLETED → CUSTOMER_ACKNOWLEDGED → SUBMITTED_FOR_REVIEW → APPROVED | RETURNED`.
  - Capture GPS coordinates (`lat`, `lng`, `accuracyMeters`, `capturedAt`) on `ARRIVED` / `WORK_COMPLETED` with explicit permission prompt. If GPS is unavailable or denied, require a documented **GPS Exception Reason** (logged in audit trail).

#### Step 2: Do the Work (Safety, Inspections, Troubleshooting & Fixes)
- **Safety Readiness Gate (Blocking when flagged):** Before transitioning to `IN_PROGRESS` on safety-sensitive jobs, require completion of the Job Hazard Checklist and Equipment Isolation/Lockout confirmation. Provide a prominent **Stop Work (Safety Hold)** button that halts the job and immediately notifies the Operations Manager.
- **Meter Reading Entry:** Input current engine hours / odometer reading with unit and optional photo proof. Reject values lower than the last verified reading unless submitted as an audited meter-replacement/correction exception.
- **Inspections Tab:** Load versioned checklist template (`Pass`, `Fail`, `Needs Attention`, `N/A`, numeric measurement, item notes, photo). Automatically flag failed items to create/link Fix items.
- **Troubleshooting & Fixes Tab:** Record observed symptoms, diagnostic tests performed, `Suspected Cause` vs. `Confirmed Root Cause`, and step-by-step Fix records (`Identified → In Progress → Waiting for Parts → Fixed → Awaiting Verification`).

#### Step 3: Record Your Work (Daily Work Log, Parts & Evidence)
- **Append-Only Daily Work Log:** Quick-add entries categorized by `Work Performed`, `Labour` (start/end), `Travel`, `Waiting` (with reason), `Diagnosis`, `Parts`, or `Blocker`.
- **Parts Usage & Requests:** Select parts from the machine's saved kit or shared catalog to record `Consumed` or `Returned` quantities. If a required part is missing, tap **Request Parts** to submit a linked Purchase Request (part, quantity, urgency, photo — no prices).
- **Before / During / After Evidence Log:** Multi-photo/document uploader requiring category tag (`Before`, `During`, `After`, `Defect`, `Test Result`, `Nameplate`) and caption. Originals are immutable.

#### Step 4: Submit Completion Report & Customer Sign-Off
- **Validation Gate:** Block submission if mandatory safety checks, required checklist items, work-performed notes, or before/after photos are missing.
- **Completion Form:** Summary of work performed, final test results, meter reading, parts used summary, outstanding issues/recommendations, and suggested next service date.
- **Customer Digital Signature:** Full-screen touch signature canvas capturing Representative Name, Designation/Phone, Signature PNG (stored privately), timestamp, and explicit checkbox: *"I acknowledge the technical work described above was completed."* (Explicitly distinct from commercial invoice approval).
- **Customer Unavailable Exception:** If no customer representative is on site, allow submitting with an authorized exception reason + photo proof, routing directly to Supervisor Review.

#### Step 5: Review Status & History
- Read-only status tracker showing `Submitted for Review → Under Supervisor Review → Approved / Returned for Correction`. If returned, display supervisor comments and highlight exact fields/evidence to fix.

### Module 4: Blockers & Third-Party Expert Escalation ("Request Help")
- Accessible via a persistent **Request Help / Report Blocker** button inside Step 1–3 of every job and from `/staff/escalations`.
- **Form Fields:** Blocker Category (`Specialist Expertise Needed`, `Missing Parts`, `Special Tools Required`, `Site Access Denied`, `Customer Approval Needed`, `Safety Hazard`, `Repeat Unresolved Failure`), Diagnostics Attempted, Urgency, Photos/Evidence, and Requested Action.
- **Behavior:** Transitions work order/visit to `BLOCKED` or `ESCALATION_REQUESTED` without closing or deleting staff progress; preserves parent work order; notifies Operations Manager; displays escalation status (e.g., *Expert Assigned: ABC Hydraulic Workshop*) to the staff member.

### Module 5: Overtime, My Expenses & My Referrals
- **Overtime (`/staff/overtime`):** View scheduled overtime shifts, submit new overtime requests (date, start/end, linked job, justification), check in/out, and track status (`Draft → Submitted → Approved / Rejected → Completed → Reconciled`). Prevent overlapping shift submissions.
- **My Expenses (`/staff/expenses`):** Submit job-linked operational expenses (category: Fuel, Transport, Site Consumables, Tools, Accommodation; date; amount; merchant; receipt photo). Track status (`Draft → Submitted → Under Review → Approved / Rejected → Reimbursed`).
- **My Referrals & Rewards (`/staff/referrals`):**
  - Submit prospective client referrals (Company Name, Contact Person, Phone/Email, Equipment/Service Interest, Notes). Auto-bind `referring_staff_id` from authenticated session (non-editable).
  - Display list of own referrals with status (`Submitted → Under Review → Approved → Customer Linked → Invoice Tracking → Threshold Qualified → Reward Approved → Paid`).
  - Show safe **Threshold Progress Bar** (percentage/stage only) and own **Reward Ledger** (Pending / Approved / Paid reward amounts).

### Module 6: Contextual AI Field Assistant (Governed)
Integrate an unobtrusive slide-over **AI Field Helper** inside the job workspace and expense form:
- **Voice-to-Work Log:** Record/transcribe technician voice note into a structured draft work log (technician must review and click *Save*).
- **Vision AI Defect & Evidence Check:** Analyze uploaded machinery photos to suggest visible defects (leaks, wear, corrosion, cracks) and flag missing before/after photos.
- **Nameplate OCR:** Scan machine nameplate photo to extract serial/model/engine details; if mismatched with DB, display side-by-side comparison for human confirmation (never auto-overwrite).
- **Guided Troubleshooting:** Ask concise field-appropriate follow-up questions grounded in approved manuals and asset history.
- **Receipt OCR (Expenses):** Extract merchant, date, and amount from uploaded receipt photo into a draft expense form.
- **Mandatory Guardrail:** Visually badge all AI outputs as `AI Suggestion — Verify Before Saving`. AI must never mark repairs verified, clear safety holds, or submit completion reports autonomously. If AI services are offline, all manual workflows must remain 100% functional.

### Module 7: Notifications & My Profile (`/staff/notifications`, `/staff/profile`)
- **Notifications:** Role-scoped inbox with unread count, deep-linking directly to the relevant job, returned report, overtime shift, expense, or referral.
- **My Profile:** Canonical HRMS profile displaying Employee ID, role, team, shift schedule, verified skills & certifications (with expiry badges), leave balance/requests, and chronological **My Activity Timeline** derived from persisted operational events.

---

## 5. ARCHITECTURE & VERCEL IMPLEMENTATION REQUIREMENTS
- **Next.js App Router Best Practices:**
  - Use a dedicated route group `app/(staff)/staff/...` with a persistent layout (`layout.tsx`) that enforces authentication and staff role checks server-side.
  - Default to React Server Components for data fetching (using `Promise.all` to avoid waterfalls); push `'use client'` strictly to interactive leaf components (signature pad, camera/QR scanner, GPS capture, forms, AI drawer).
  - Organize mutations in domain-grouped Server Actions (`lib/actions/staff-attendance.ts`, `lib/actions/staff-jobs.ts`, `lib/actions/staff-worklogs.ts`, `lib/actions/staff-escalations.ts`, `lib/actions/staff-expenses.ts`, `lib/actions/staff-referrals.ts`) with Zod validation and server-side RBAC checks on every action.
  - Use `await params`, `await searchParams`, `await cookies()`, and `await headers()` per Next.js async request API standards.
- **File Uploads & Security:**
  - Use direct-to-storage presigned uploads (Vercel Blob or S3) with strict MIME-type and file-size validation so large field photos/videos never hit Vercel Serverless Function payload limits.
  - Serve selfies, signatures, and evidence strictly via authenticated, short-lived signed URLs.
- **Database & Audit:**
  - Every state transition (visit status, safety hold, escalation, completion submission, attendance correction) must run inside a database transaction and write an immutable `audit_events` record (`actor_id`, `entity_type`, `entity_id`, `action`, `previous_state`, `new_state`, `reason`, `timestamp`).

---

## 6. VERIFICATION & ACCEPTANCE CHECKLIST
Do not declare the Staff Dashboard complete until all of the following are verified end-to-end:
1. **Financial Isolation Test:** Authenticated as `FIELD_STAFF`, attempt direct API/Server Action calls for profit reports, invoice totals, supplier prices, and another staff member's profile/expenses/referrals — all MUST return `403 Forbidden` or empty RLS-filtered sets.
2. **Attendance Lifecycle:** Complete check-in with selfie (and test fallback exception), break, and check-out; verify gross vs. net attendance calculation and audit log.
3. **Full 5-Step Job Execution:** Accept assigned job → pass Safety Readiness Gate → GPS check-in (and test GPS exception) → record valid meter reading (and verify regression rejection) → complete inspection checklist → log daily work & parts → upload before/after photos → capture customer signature → submit completion report.
4. **Blocker & Escalation Flow:** Trigger *Request Expert Help* mid-job; verify parent work order remains open, staff progress is preserved, and status updates to `ESCALATION_REQUESTED`.
5. **Overtime, Expense & Referral Flows:** Submit an overtime request (verify overlap rejection), submit a receipted expense, and submit a client referral (verify auto-attribution and non-exposure of commercial invoice amounts).
6. **AI Outage Resilience:** Disable AI gateway credentials and confirm manual work logging, inspections, evidence upload, and completion reporting still work cleanly.
7. **Mobile Responsiveness:** Verify all screens at `375px` (mobile) and `1280px` (desktop) viewports with zero horizontal overflow and accessible touch targets.

**Start by auditing the existing repository's auth, RLS policies, and schema, then propose the exact file map and database migrations before writing code.**

# DETAILED BUILD PROMPT: POWERLINE MACHINERY — SUPER ADMIN DASHBOARD & GOVERNANCE CONSOLE

## 1. ROLE, CONTEXT & H8-HCM v1 DOCTRINE
Act as a Principal Enterprise Solution Architect, Full-Stack Lead, Security Engineer, Data Architect, and UX Systems Designer.

Your task is to build and integrate the **Super Admin Dashboard & Platform Governance Console** inside the existing standalone **Powerline Machinery Business Operating Platform** (Next.js App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui + Radix primitives, PostgreSQL with Row Level Security, deployed on Vercel).

### Operating Rules
- **Protocol:** `F8 (Find) → N8 (Name) → I8 (Imagine) → IT8 (Iterate) → E8 (Evaluate) → A8 (Adapt) → IN8 (Integrate) → X8 (Execute)`.
- **Truth Protocol:** Never display hardcoded sample metrics as live company data, never claim an unconfigured integration (Zoho, WhatsApp, external payroll) is active, and never claim compliance/certification merely because fields exist.
- **Preservation:** Inspect the existing repository and database schema first. Reuse canonical entities and existing Phase 1 MVP modules; do not create duplicate registries or parallel databases.
- **Definition of Done:** `Purpose + Metadata + Data + Actions + State + Server-Side RBAC/RLS + Immutable Audit Trail + Verification`.

---

## 2. ARCHITECTURE, NAVIGATION & ADAPTIVE UI
Design a high-craft **Industrial Command Center** desktop-first (and tablet-responsive) executive console.

### Visual & Interaction Standards
- **Theme:** Clean light-first operational mode + high-contrast dark command mode toggle. Steel Slate neutrals, Signal Blue (`#2563EB`) primary actions, `Inter` for UI, `JetBrains Mono` (`tabular-nums`) for IDs, serial numbers, KPIs, and financial figures.
- **Top Command Bar:**
  1. **Workspace Switcher:** `Service & Control` | `Accounting` | `HRMS`
  2. **Global Command Search (`Cmd/Ctrl + K`):** Instant search across Customers, Assets/Serials, Job Cards, POs, Staff, and Settings.
  3. **Experience Level Toggle:** `Basic` | `Standard` | `Advanced` | `Architect` (controls UI density and power-user panels without altering RBAC).
  4. **Quick Actions:** `+ New Work Order`, `+ New PO`, `Approvals Inbox (badge)`, `System Health Indicator`.
- **Master Admin Sidebar (Collapsible, Permission-Scoped):**
  - *Core Operations:* `Command Center`, `Approvals Inbox`, `CRM & Customer 360`, `Customer Machines & PM`, `Service Desk & Jobs`, `Field Dispatch & Escalations`, `Inventory & Procurement`, `Advanced DMS & Proposal Studio`
  - *Finance & Workforce:* `Accounting & Profitability`, `HRMS & Attendance`, `Overtime Management`, `Referrals & Rewards`
  - *Platform & Architect Tools:* `No-Code Studio`, `Workflow Builder`, `AI Control Center`, `API Gateway & Integrations`, `Data Quality & Reports`, `Administration & Audit Logs`

---

## 3. DETAILED MODULE SPECIFICATIONS

### Module 1: Executive Command Center (`/admin`)
- **Live KPI Strip (Documented Formulas & Drill-Downs):**
  - Active Fleet & PM Compliance %
  - Open / Emergency / Blocked Work Orders & Active Expert Escalations
  - Pending Approvals Count (POs, Expenses, Overtime, Referrals)
  - Monthly Job Revenue vs. Recognized Job Costs & Gross Margin (`AED`)
  - Stock Valuation & Critical Parts Shortages
- **6 Actionable Operational Queues:** `New Jobs`, `Upcoming`, `In Progress`, `Blocked`, `Awaiting Review`, `Completed / Closed` — each row showing Job Card #, Customer, Machine, Assigned Staff/Subcontractor, Due Date, Status, and Next Action.
- **Live Operations & Telemetry Panels:** Dispatch utilization overview, upcoming AMC/Warranty expiries, overdue maintenance alerts, and recent critical audit events.

### Module 2: Centralized Approvals Inbox (`/admin/approvals`)
- Unified, filterable approval queue with tabs for: `Purchase Orders`, `Subcontract Engagements`, `Expenses`, `Overtime`, `Staff Referrals`, `Reward Settlements`, `High-Risk Config Changes`.
- Clicking any item opens a side-by-side **Decision Drawer** showing full source context (e.g., PO vs. quotes, job cost impact, referral invoice ledger, or field dependency impact).
- Enforce **anti-self-approval** (creator cannot approve their own PO/expense/reward unless an explicit, audited override policy is enabled), mandatory rejection reasons, and immutable approval history.

### Module 3: Identity, RBAC, Delegation & Security (`/admin/settings/access`)
- **User & Staff Lifecycle:** Invite/create users, bind Auth IDs to canonical `staff_profiles`, suspend/reactivate, and execute safe offboarding (revokes sessions/access immediately while preserving historical records).
- **Role & Permission Matrix:** Manage granular permissions (`view`, `create`, `edit`, `approve`, `delete/archive`, `export`) per module and sensitive field group (e.g., Finance Margins, Supplier Rates, HR Biometrics).
- **Approval Thresholds & Delegation:** Configure dynamic monetary limits for POs/expenses and time-bound approval delegation.

### Module 4: No-Code Studio (`/admin/studio`)
Build three interconnected visual builders sharing one versioned metadata schema:
1. **Custom Field Builder (`/admin/studio/fields`):**
   - Create reusable fields (text, number, currency, date, duration, select/multi-select, dependent dropdown, entity reference, calculated/derived) with permanent `field_key` decoupled from `display_label`.
   - **Existing Field Editor:** Classify fields as `Configurable Standard`, `Custom`, or `System-Critical` (locked against unsafe retyping/deletion). Run automated **Impact & Dependency Analysis** before publishing edits.
   - **Industry Templates Library:** Pre-built field packs aligned with heavy machinery/maintenance norms (reference metadata only; never claim formal ISO certification).
2. **Custom Form Builder (`/admin/studio/forms`):**
   - 3-panel drag-and-drop canvas (Components | Live Canvas | Properties), visual `IF/THEN` conditional logic builder, desktop/tablet/mobile preview, and validated submission targets (bound to registered application services, never raw SQL).
3. **Custom Page Builder (`/admin/studio/pages`):**
   - Visual layout composer for dashboards, list/detail views, and feature pages using an **allowlisted component registry** (KPI cards, data tables, filters, charts, forms, action buttons).
   - Bind components to authorized data sources and registered business actions. Enforce strict server-side RBAC on every rendered page—creating a page never grants unauthorized data access.
   - Full versioning: `Draft → Validate → Preview (Sandbox) → Publish → Rollback`.

### Module 5: Workflow Builder & AI Governance Control Center
- **Visual Workflow Builder (`/admin/workflows`):** Configure event triggers, conditions, approval steps, SLA clocks, and role-scoped notifications. Hard-coded guardrail: workflows cannot bypass safety holds, RBAC, or mandatory financial approvals.
- **AI Control Center (`/admin/ai`):**
  - **Model & Provider Registry:** Configure provider-agnostic AI Gateway endpoints (Vision AI, OCR, LLM reasoning, transcription), fallback models, and rate/cost caps.
  - **AI Services & Prompt Library:** Enable/disable individual AI services (Job Intake, Voice-to-Work-Log, Vision Defect Analysis, Nameplate OCR, Proposal Studio, Management Briefings) with versioned prompts and execution-level caps (`Assist`, `Recommend`, `Prepare`, `Execute`).
  - **AI Governance & Audit:** Hard-block AI from autonomously approving payouts, clearing safety holds, or closing jobs. Log model version, user, source references, latency, token cost, and human overrides.

### Module 6: Accounting, Procurement & Policy Administration
- **Accounting & Tax Settings (`/admin/settings/finance`):** Manage Chart of Accounts, Cost Centres, UAE VAT rates and recoverability policies, currency (`AED`), and budget periods.
- **Procurement & Maintenance Policies (`/admin/settings/operations`):** Manage approved subcontractor directory, supplier scorecards, 4-type PO rules, warehouse definitions, maintenance kit versioning, and 30/15/7-day reminder schedules.
- **HRMS, Overtime & Referral Policies (`/admin/settings/workforce`):** Configure shift templates, break/overtime calculation rules, selfie-attendance consent & retention periods, and versioned **Referral Reward Policies** (single vs. cumulative paid-invoice threshold, reward formula, cancellation/refund reversal rules).

### Module 7: API Gateway, Webhooks, Zoho Suite & CRM Import/Map (`/admin/integrations`)
- **API Gateway:** Generate/revoke scoped API keys, configure rate limits, view OpenAPI docs, and inspect request/error logs.
- **Webhook Management:** Configure outbound event subscriptions (HMAC-SHA256 signed payloads, exponential backoff retries, dead-letter queue with manual replay) and inbound webhook endpoints with replay protection.
- **Zoho CRM & Zoho Books Connector:** OAuth2 connection manager, entity/field mapping UI, bidirectional sync controls, conflict resolution rules, and sync reconciliation logs. (Show clearly as `Not Connected` until valid credentials are configured.)
- **CRM Import & Map Wizard:** Upload CSV/Excel or connect external CRM → visual column-to-field mapping → dry-run validation & duplicate detection → transactional import with error report and rollback.

### Module 8: Data Quality, Audit Logs & Zero-State Onboarding (`/admin/system`)
- **Data Quality Monitor:** Automated scans surfacing missing machine serials, stale meter readings, orphaned records, duplicate customer candidates, and failed background/cron jobs.
- **Immutable Audit Log Explorer:** Filterable by actor, module, entity ID, action, date range, and before/after JSON diff (with secrets/PII redacted). Exportable to CSV/JSON for authorized auditors.
- **Zero-State Onboarding Checklist:** Interactive setup progress tracker for clean deployments (Organization Profile → Branches/Warehouses → Tax/Currency → Roles & Staff → Maintenance Kits → Integrations → Go-Live Readiness).

---

## 4. VERCEL & SERVER-SIDE IMPLEMENTATION REQUIREMENTS
- **Route Structure:** Dedicated `app/(admin)/admin/...` route group with server-side layout guard verifying `ADMIN` / `SUPER_ADMIN` role and active session before rendering.
- **Server Components & Actions:** Fetch dashboard data in React Server Components (`Promise.all` for parallel queries); group mutations in typed Server Actions (`lib/actions/admin-*.ts`) with Zod validation, database transactions, and `audit_events` logging.
- **Async & Cron Architecture:**
  - Secure scheduled tasks via `vercel.json` Cron Jobs (`Authorization: Bearer ${CRON_SECRET}`) for data-quality scans, maintenance reminders, SLA checks, and contract expiries.
  - Offload heavy tasks (CRM bulk imports, Zoho sync, webhook retries, Vision AI/OCR, PDF generation) to an async queue (Upstash QStash / Inngest / Trigger.dev) to avoid Vercel Serverless Function timeouts.
- **Environment Governance:** Provide `/api/health` (DB + queue connectivity check) and strict separation of `Development`, `Preview (Staging)`, and `Production` environment variables in Vercel.

---

## 5. VERIFICATION & ACCEPTANCE CHECKLIST
Do not declare the Super Admin Dashboard complete until verified end-to-end:
1. **RBAC & RLS Enforcement:** Non-admin roles attempting to access `/admin/*` routes, Server Actions, or API Gateway endpoints receive `403 Forbidden`.
2. **Approval Integrity:** Verify anti-self-approval on POs/rewards, mandatory rejection reasons, and audit trail generation.
3. **No-Code Studio Safety:** Create a custom field, build a conditional form, publish a custom page, verify RBAC enforcement on the published page, and test version rollback without losing historical submissions. Attempt to delete a system-critical field and confirm it is blocked.
4. **AI Governance:** Verify AI service toggle, cost logging, and hard-blocking of unauthorized autonomous actions.
5. **Integrations & Import:** Test webhook signature generation + retry queue, dry-run + execute + rollback a CSV customer/machine import, and verify Zoho connector displays unconfigured state cleanly without fake success.
6. **Zero-State & Audit:** Verify a clean database boots into the Zero-State Setup Checklist with zero crashes or hardcoded fake KPIs, and every admin configuration change appears in the Audit Log Explorer.

**Begin by auditing the existing repository's admin routes, RLS policies, and schema, then present the exact file map and migration plan before writing code.  
  
  
  
  
**