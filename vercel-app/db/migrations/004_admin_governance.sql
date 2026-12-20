-- 004_admin_governance.sql
-- Super Admin Dashboard & Governance Console. Append only. References only.
-- Money = fils. Times = timestamptz. No fake sample data (V design).

-- Role expansion: add super_admin, keep all existing roles
alter table user_roles drop constraint if exists user_roles_role_check;
alter table user_roles add constraint user_roles_role_check
  check (role in ('super_admin','admin','ops_manager','technician','field_staff','mechanic','accountant','hr','readonly'));

-- Safe alters
alter table tenant_settings add column if not exists chart_id text;
alter table tenant_settings add column if not exists cost_centre_default text;
alter table tenant_settings add column if not exists budget_period text;
alter table referral_rewards add column if not exists override_policy boolean not null default false;

-- Approvals (unified inbox)
create table if not exists approvals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('Purchase Orders','Subcontract Engagements','Expenses','Overtime','Staff Referrals','Reward Settlements','High-Risk Config Changes')),
  entity_id text not null,
  entity_ref text,
  requested_by uuid not null,
  requested_by_name text,
  amount_fils bigint not null default 0,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  reason text,
  decided_by uuid,
  decided_at timestamptz,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists purchase_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  supplier text not null,
  total_fils bigint not null default 0,
  status text not null default 'Draft' check (status in ('Draft','Submitted','Approved','Rejected')),
  requested_by uuid not null,
  created_at timestamptz not null default now(),
  unique(owner_id, ref)
);

-- Finance masters
create table if not exists chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  code text not null,
  name text not null,
  account_type text not null,
  unique(owner_id, code)
);
create table if not exists cost_centres (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  code text not null,
  name text not null,
  unique(owner_id, code)
);

-- Access control
create table if not exists approval_thresholds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  module text not null,
  limit_fils bigint not null default 0,
  delegation_to uuid,
  delegation_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists role_permissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  role text not null,
  module text not null,
  action text not null check (action in ('view','create','edit','approve','delete/archive','export')),
  field_group text not null default 'general',
  unique(owner_id, role, module, action, field_group)
);

-- No-Code Studio (versioned metadata schema, one tables)
create table if not exists custom_fields (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  field_key text not null,
  display_label text not null,
  kind text not null check (kind in ('text','number','currency','date','duration','select','multi_select','dependent_dropdown','entity_ref','calculated')),
  classification text not null default 'Custom' check (classification in ('Configurable Standard','Custom','System-Critical')),
  options jsonb not null default '{}'::jsonb,
  version int not null default 1,
  status text not null default 'Draft' check (status in ('Draft','Published','Archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, field_key)
);
create table if not exists custom_forms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  schema jsonb not null default '{}'::jsonb,
  status text not null default 'Draft' check (status in ('Draft','Published','Archived')),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists custom_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  layout jsonb not null default '{}'::jsonb,
  status text not null default 'Draft' check (status in ('Draft','Validate','Preview','Published','Rolled Back')),
  version int not null default 1,
  allowed_roles jsonb not null default '["admin","super_admin"]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists studio_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  entity_type text not null,
  entity_id uuid not null,
  version int not null,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

-- Workflows
create table if not exists workflows (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  triggers jsonb not null default '{}'::jsonb,
  steps jsonb not null default '{}'::jsonb,
  status text not null default 'Draft' check (status in ('Draft','Active','Paused')),
  created_at timestamptz not null default now()
);

-- AI Control Center
create table if not exists ai_services (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  service_key text not null,
  enabled boolean not null default false,
  cap_level text not null default 'Assist' check (cap_level in ('Assist','Recommend','Prepare','Execute')),
  prompt_version int not null default 1,
  cost_cap_fils bigint not null default 0,
  unique(owner_id, service_key)
);
create table if not exists ai_invocations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  service_key text not null,
  model_version text not null default 'none',
  user_id uuid,
  source_ref text,
  latency_ms int not null default 0,
  token_cost_fils bigint not null default 0,
  override_note text,
  created_at timestamptz not null default now()
);

-- API Gateway & Webhooks
create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  key_hash text not null,
  scopes jsonb not null default '[]'::jsonb,
  rate_limit int not null default 1000,
  revoked boolean not null default false,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists webhooks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  url text not null,
  secret_hash text not null,
  events jsonb not null default '[]'::jsonb,
  status text not null default 'Active' check (status in ('Active','Paused')),
  retry_count int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  webhook_id uuid references webhooks(id) on delete cascade,
  payload jsonb not null,
  signature text not null default '',
  status text not null default 'Queued' check (status in ('Queued','Sent','Failed','Dead Letter')),
  attempts int not null default 0,
  created_at timestamptz not null default now()
);

-- Integrations & Import
create table if not exists integrations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  provider text not null,
  status text not null default 'Not Connected' check (status in ('Connected','Not Connected','Error')),
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(owner_id, provider)
);
insert into integrations (owner_id, provider, status) values ('11111111-1111-1111-1111-111111111111','Zoho CRM','Not Connected'), ('11111111-1111-1111-1111-111111111111','Zoho Books','Not Connected')
on conflict (owner_id, provider) do nothing;
create table if not exists import_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  file_name text not null,
  mapping jsonb not null default '{}'::jsonb,
  status text not null default 'Dry Run' check (status in ('Dry Run','Imported','Rolled Back')),
  row_count int not null default 0,
  error_report jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- System
create table if not exists data_quality_scans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null,
  findings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists onboarding_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  step text not null,
  done boolean not null default false,
  unique(owner_id, step)
);

-- RLS
do $$
declare t text;
begin
  for t in select unnest(array[
    'approvals','purchase_orders','chart_of_accounts','cost_centres',
    'approval_thresholds','role_permissions','custom_fields','custom_forms',
    'custom_pages','studio_versions','workflows','ai_services','ai_invocations',
    'api_keys','webhooks','webhook_deliveries','integrations','import_sessions',
    'data_quality_scans','onboarding_checks'
  ]) loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

create index if not exists approvals_status on approvals(owner_id, status, created_at desc);
create index if not exists ai_invocations_at on ai_invocations(owner_id, created_at desc);
create index if not exists audit_owner_at2 on audit_log(owner_id, at desc);
insert into onboarding_checks (owner_id, step) values
  ('11111111-1111-1111-1111-111111111111','Organization Profile'),
  ('11111111-1111-1111-1111-111111111111','Branches/Warehouses'),
  ('11111111-1111-1111-1111-111111111111','Tax/Currency'),
  ('11111111-1111-1111-1111-111111111111','Roles & Staff'),
  ('11111111-1111-1111-1111-111111111111','Maintenance Kits'),
  ('11111111-1111-1111-1111-111111111111','Integrations'),
  ('11111111-1111-1111-1111-111111111111','Go-Live Readiness')
on conflict (owner_id, step) do nothing;
-- Seed 3 System-Critical fields (locked)
insert into custom_fields (owner_id, field_key, display_label, kind, classification, status) values
  ('11111111-1111-1111-1111-111111111111','machine_serial','Machine Serial','entity_ref','System-Critical','Published'),
  ('11111111-1111-1111-1111-111111111111','customer_id','Customer ID','entity_ref','System-Critical','Published'),
  ('11111111-1111-1111-1111-111111111111','job_ref','Job Card #','text','System-Critical','Published')
on conflict (owner_id, field_key) do nothing;
