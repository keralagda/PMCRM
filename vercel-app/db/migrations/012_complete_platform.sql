-- 012_complete_platform.sql
-- Idempotent migration adding: Customer Invoicing/AR, DMS & Proposal Studio,
-- HRMS Shifts & Certifications, Warehouses & Stock Transfers, Workflow Runs,
-- Rental Agreements, and QMS/HSE records. All RLS-protected.

create table if not exists customer_invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  invoice_no text not null,
  customer_id uuid references customers(id) on delete set null,
  work_order_id uuid references work_orders(id) on delete set null,
  quote_id uuid references crm_quotes(id) on delete set null,
  issue_date date not null default current_date,
  due_date date not null,
  subtotal_fils bigint not null default 0,
  vat_rate numeric(6,2) not null default 0,
  vat_fils bigint not null default 0,
  total_fils bigint not null default 0,
  paid_fils bigint not null default 0,
  status text not null default 'Draft' check (status in ('Draft','Sent','Part Paid','Paid','Overdue','Void')),
  journal_ref text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists customer_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  invoice_id uuid not null references customer_invoices(id) on delete cascade,
  amount_fils bigint not null check (amount_fils > 0),
  paid_date date not null default current_date,
  method text not null default 'Bank Transfer' check (method in ('Bank Transfer','Cash','Cheque','Card','Other')),
  reference text,
  note text,
  journal_ref text,
  created_at timestamptz not null default now()
);

create table if not exists dms_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  doc_no text not null,
  title text not null,
  doc_type text not null default 'Proposal' check (doc_type in ('Proposal','Inspection Chart','Fixes Chart','Invoice','Other Bill','Manual','AMC Contract','Certificate','Report')),
  entity_type text,
  entity_id text,
  customer_id uuid references customers(id) on delete set null,
  version int not null default 1,
  status text not null default 'Draft' check (status in ('Draft','Uploaded','Validated','Approved','Finalized','Archived')),
  content_json jsonb not null default '{}'::jsonb,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists hrms_shifts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  start_time text not null default '08:00',
  end_time text not null default '17:00',
  break_minutes int not null default 60,
  working_days text not null default 'Mon-Sat',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists staff_certifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  staff_id uuid not null references staff_profiles(id) on delete cascade,
  name text not null,
  issuer text,
  issued_date date,
  expiry_date date,
  status text not null default 'Valid' check (status in ('Valid','Expiring Soon','Expired','Revoked')),
  created_at timestamptz not null default now()
);

create table if not exists warehouses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  code text not null,
  name text not null,
  location text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists stock_transfers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  transfer_no text not null,
  from_warehouse_id uuid references warehouses(id) on delete set null,
  to_warehouse_id uuid references warehouses(id) on delete set null,
  product_id uuid references products(id) on delete set null,
  qty numeric(12,2) not null check (qty > 0),
  status text not null default 'Requested' check (status in ('Requested','In Transit','Completed','Cancelled')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists workflow_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  workflow_id uuid references workflows(id) on delete cascade,
  trigger_event text not null,
  status text not null default 'Completed' check (status in ('Completed','Blocked','Failed')),
  actions_log jsonb not null default '[]'::jsonb,
  payload jsonb not null default '{}'::jsonb,
  error text,
  ran_at timestamptz not null default now()
);

create table if not exists rental_agreements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  rental_no text not null,
  customer_id uuid references customers(id) on delete set null,
  machine_id uuid references machines(id) on delete set null,
  start_date date not null,
  end_date date not null,
  billing_cycle text not null default 'Monthly' check (billing_cycle in ('Daily','Weekly','Monthly','Meter')),
  rate_fils bigint not null default 0,
  deposit_fils bigint not null default 0,
  status text not null default 'Reserved' check (status in ('Reserved','Active','Returned','Cancelled')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists qms_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  kind text not null default 'NCR' check (kind in ('NCR','CAPA','Incident','Near-Miss','Permit-to-Work')),
  title text not null,
  severity text not null default 'normal' check (severity in ('low','normal','high','critical')),
  root_cause text,
  corrective_action text,
  status text not null default 'Open' check (status in ('Open','Investigating','Action Pending','Verified','Closed')),
  created_at timestamptz not null default now()
);

-- Enable RLS & owner isolation policies
do $$
declare t text;
begin
  foreach t in array array[
    'customer_invoices','customer_invoice_payments','dms_documents',
    'hrms_shifts','staff_certifications','warehouses','stock_transfers',
    'workflow_runs','rental_agreements','qms_records'
  ] loop
    execute format('alter table %I enable row level security', t);
    if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_owner_all') then
      execute format('create policy %I on %I using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t || '_owner_all', t);
    end if;
  end loop;
end $$;

create index if not exists idx_cust_inv_owner_status on customer_invoices (owner_id, status);
create index if not exists idx_dms_owner_type on dms_documents (owner_id, doc_type, status);
create index if not exists idx_staff_cert_owner_exp on staff_certifications (owner_id, expiry_date);
create index if not exists idx_wf_runs_owner_at on workflow_runs (owner_id, ran_at desc);
create index if not exists idx_rentals_owner_status on rental_agreements (owner_id, status);
create index if not exists idx_qms_owner_status on qms_records (owner_id, status);
