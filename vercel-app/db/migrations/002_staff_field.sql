-- 002_staff_field.sql
-- Field Staff & Mechanic Dashboard. Append only. Never edit shipped tables in place.
-- All money = integer fils. All times = timestamptz, shown Asia/Dubai.
-- No price, margin, invoice or payroll columns in field tables (V isolation).

-- Extend audit_log with state machine fields
alter table audit_log add column if not exists previous_state jsonb;
alter table audit_log add column if not exists new_state jsonb;
alter table audit_log add column if not exists reason text;

-- Extend existing tables (safe, additive only)
alter table work_orders add column if not exists blocked_reason text;
alter table work_orders add column if not exists opened_at timestamptz not null default now();
alter table work_orders add column if not exists visit_state text not null default 'SCHEDULED'
  check (visit_state in ('SCHEDULED','ACCEPTED','TRAVELLING','ARRIVED','IN_PROGRESS','PAUSED_WAITING','WORK_COMPLETED','CUSTOMER_ACKNOWLEDGED','SUBMITTED_FOR_REVIEW','APPROVED','RETURNED','BLOCKED','ESCALATION_REQUESTED'));
alter table work_orders add column if not exists safety_hold boolean not null default false;

alter table service_visits add column if not exists state text not null default 'SCHEDULED'
  check (state in ('SCHEDULED','ACCEPTED','TRAVELLING','ARRIVED','IN_PROGRESS','PAUSED_WAITING','WORK_COMPLETED','CUSTOMER_ACKNOWLEDGED','SUBMITTED_FOR_REVIEW','APPROVED','RETURNED','BLOCKED','ESCALATION_REQUESTED'));
alter table service_visits add column if not exists gps_lat numeric;
alter table service_visits add column if not exists gps_lng numeric;
alter table service_visits add column if not exists gps_accuracy numeric;
alter table service_visits add column if not exists gps_captured_at timestamptz;
alter table service_visits add column if not exists gps_exception_reason text;
alter table service_visits add column if not exists tech_staff_id uuid references staff_profiles(id) on delete set null;

alter table machines add column if not exists engine_model text;
alter table machines add column if not exists coverage_badge text not null default 'Unknown'
  check (coverage_badge in ('Covered','Billable','Unknown'));

alter table maintenance_kits add column if not exists notes text;
create table if not exists kit_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kit_id uuid not null references maintenance_kits(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  sku text not null,
  qty numeric not null default 1,
  alternative_sku text,
  unique(owner_id, kit_id, sku)
);

alter table work_logs add column if not exists category text not null default 'Work Performed'
  check (category in ('Work Performed','Labour','Travel','Waiting','Diagnosis','Parts','Blocker'));

alter table signatures add column if not exists designation text;
alter table signatures add column if not exists phone text;
alter table signatures add column if not exists acknowledged boolean not null default false;
alter table signatures add column if not exists exception_reason text;

alter table escalations add column if not exists diagnostics text;
alter table escalations add column if not exists urgency text not null default 'normal';
alter table escalations add column if not exists requested_action text;
alter table escalations add column if not exists assigned_to_name text;

alter table notifications add column if not exists staff_id uuid references staff_profiles(id) on delete set null;
alter table notifications add column if not exists entity_type text;
alter table notifications add column if not exists entity_id text;
alter table notifications add column if not exists href text;

alter table staff_profiles add column if not exists team text;
alter table staff_profiles add column if not exists shift_name text;
alter table staff_profiles add column if not exists skills jsonb not null default '[]'::jsonb;
alter table staff_profiles add column if not exists certifications jsonb not null default '[]'::jsonb;
alter table staff_profiles add column if not exists leave_balance int not null default 0;

-- ---------- New field tables ----------
create table if not exists job_assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  role_on_job text not null default 'assigned',
  created_at timestamptz not null default now(),
  unique(owner_id, work_order_id, staff_id)
);

create table if not exists attendance_punches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  kind text not null check (kind in ('CHECK_IN','CHECK_OUT','BREAK_START','BREAK_END')),
  status text not null default 'VERIFIED' check (status in ('VERIFIED','EXCEPTION_PENDING')),
  exception_reason text,
  selfie_file_id uuid references files(id) on delete set null,
  at timestamptz not null default now()
);

create table if not exists attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  punch_id uuid references attendance_punches(id) on delete set null,
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  created_at timestamptz not null default now()
);

create table if not exists overtime_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  job_id uuid references work_orders(id) on delete set null,
  date date not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  justification text not null,
  status text not null default 'Draft' check (status in ('Draft','Submitted','Approved','Rejected','Completed','Reconciled')),
  created_at timestamptz not null default now(),
  check(end_at > start_at)
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  job_id uuid references work_orders(id) on delete set null,
  category text not null check (category in ('Fuel','Transport','Site Consumables','Tools','Accommodation')),
  amount_fils bigint not null check(amount_fils > 0),
  merchant text not null,
  expense_date date not null,
  receipt_file_id uuid references files(id) on delete set null,
  status text not null default 'Draft' check (status in ('Draft','Submitted','Under Review','Approved','Rejected','Reimbursed')),
  created_at timestamptz not null default now()
);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  referring_staff_id uuid not null references staff_profiles(id) on delete cascade,
  company_name text not null,
  contact_person text not null,
  contact_phone text,
  contact_email text,
  interest text,
  notes text,
  stage text not null default 'Submitted'
    check (stage in ('Submitted','Under Review','Approved','Customer Linked','Invoice Tracking','Threshold Qualified','Reward Approved','Paid')),
  threshold_progress_percent numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists referral_rewards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  referral_id uuid references referrals(id) on delete set null,
  amount_fils bigint not null default 0,
  status text not null default 'Pending' check (status in ('Pending','Approved','Paid')),
  created_at timestamptz not null default now()
);

create table if not exists hazard_checklists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  item text not null,
  result text not null check (result in ('Pass','Fail','Needs Attention','N/A')),
  notes text,
  at timestamptz not null default now()
);

create table if not exists inspections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  template_version int not null default 1,
  item text not null,
  result text not null check (result in ('Pass','Fail','Needs Attention','N/A')),
  measurement numeric,
  measurement_unit text,
  notes text,
  photo_file_id uuid references files(id) on delete set null,
  fix_id uuid,
  at timestamptz not null default now()
);

create table if not exists fixes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  symptom text not null,
  tests_performed text not null default '',
  suspected_cause text,
  root_cause text,
  status text not null default 'Identified'
    check (status in ('Identified','In Progress','Waiting for Parts','Fixed','Awaiting Verification')),
  at timestamptz not null default now()
);

create table if not exists parts_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  sku text not null,
  qty numeric not null check(qty > 0),
  urgency text not null default 'normal',
  photo_file_id uuid references files(id) on delete set null,
  status text not null default 'Requested' check (status in ('Requested','Approved','Rejected','Supplied')),
  created_at timestamptz not null default now()
);

create table if not exists parts_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  sku text not null,
  qty numeric not null,
  kind text not null check (kind in ('Consumed','Returned')),
  staff_id uuid references staff_profiles(id) on delete set null,
  at timestamptz not null default now()
);

create table if not exists completion_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  summary text not null,
  test_results text not null default '',
  meter numeric,
  parts_summary text not null default '',
  outstanding text not null default '',
  next_service_at timestamptz,
  exception_reason text,
  status text not null default 'Submitted' check (status in ('Submitted','Under Supervisor Review','Approved','Returned')),
  created_at timestamptz not null default now()
);

create table if not exists report_returns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  report_id uuid not null references completion_reports(id) on delete cascade,
  supervisor_comment text not null,
  fields_to_fix text not null default '',
  at timestamptz not null default now()
);

create table if not exists leave_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  from_date date not null,
  to_date date not null,
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  created_at timestamptz not null default now()
);

create index if not exists job_assignments_staff on job_assignments(owner_id, staff_id);
create index if not exists attendance_staff_at on attendance_punches(owner_id, staff_id, at desc);
create index if not exists expenses_staff on expenses(owner_id, staff_id, created_at desc);
create index if not exists referrals_staff on referrals(owner_id, referring_staff_id, created_at desc);
create index if not exists overtime_staff on overtime_requests(owner_id, staff_id, date);
create index if not exists fixes_wo on fixes(owner_id, work_order_id);
create index if not exists inspections_wo on inspections(owner_id, work_order_id);
