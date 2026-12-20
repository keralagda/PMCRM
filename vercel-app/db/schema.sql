-- Powerline Platform Core (Option B: PostgreSQL + RLS)
-- Every table: owner_id = auth user id. RLS is ON. Policy: owner_id = auth.uid().
-- Money = integer fils (AED minor units). Times = timestamptz, shown in Asia/Dubai.
-- Append new tables in later phases; never edit shipped tables in place.

-- Portability shim: auth.uid() normally comes from Supabase Auth.
-- Here it reads app.owner_id, which the server sets per request (see src/lib/db.ts).
create schema if not exists auth;
create or replace function auth.uid() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.owner_id', true), '')::uuid $$;

create extension if not exists pgcrypto;

-- ---------- Canonical masters ----------
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  emirate text,
  phone text,
  email text,
  created_at timestamptz not null default now()
);
create table if not exists customer_contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  customer_id uuid not null references customers(id) on delete cascade,
  name text not null,
  role text,
  phone text,
  email text
);
create table if not exists customer_sites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  customer_id uuid not null references customers(id) on delete cascade,
  name text not null,
  address text,
  emirate text
);
create table if not exists machines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  customer_id uuid references customers(id) on delete set null,
  name text not null,
  serial text not null,
  make text,
  model text,
  year int,
  engine_specs jsonb,
  meter numeric not null default 0,
  status text not null default 'active',
  next_service_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, serial)
);
create table if not exists meter_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  machine_id uuid not null references machines(id) on delete cascade,
  meter numeric not null,
  recorded_at timestamptz not null default now(),
  recorded_by uuid
);
-- meter_readings is append-only: no update/delete grants for app role.

create table if not exists staff_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  employee_no text,
  role text not null,
  phone text,
  auth_user_id uuid,
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  sku text not null,
  name text not null,
  unit text not null default 'pc',
  stock numeric not null default 0,
  reorder_at numeric not null default 0,
  cost_fils bigint not null default 0,
  created_at timestamptz not null default now(),
  unique (owner_id, sku)
);

-- ---------- RBAC ----------
create table if not exists user_roles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  auth_user_id uuid not null,
  role text not null check (role in ('admin','ops_manager','technician','accountant','hr','readonly')),
  unique (owner_id, auth_user_id)
);

-- ---------- Core services ----------
create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  entity text not null,
  entity_id text not null,
  action text not null,
  actor uuid not null,
  at timestamptz not null default now()
);
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null,
  body text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists tenant_settings (
  owner_id uuid primary key,
  currency text not null default 'AED',
  vat_rate numeric not null default 0,
  vat_recoverable boolean not null default false,
  timezone text not null default 'Asia/Dubai',
  experience text not null default 'standard',
  theme text not null default 'light'
);
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  bucket text not null,
  object_key text not null,
  name text not null,
  size_bytes bigint not null,
  mime text not null,
  entity_type text,
  entity_id text,
  created_at timestamptz not null default now()
);
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null,
  entity_type text,
  entity_id text,
  lifecycle_state text not null default 'draft'
    check (lifecycle_state in ('draft','uploaded','validated','approved','finalized','archived')),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Phase 1 service domain (tables; logic in later commits) ----------
create table if not exists work_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  title text not null,
  customer_id uuid references customers(id) on delete set null,
  machine_id uuid references machines(id) on delete set null,
  assigned_to uuid,
  status text not null default 'open',
  step int not null default 1 check (step between 1 and 5),
  priority text not null default 'normal',
  details text not null default '',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, ref)
);
create table if not exists service_visits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  started_at timestamptz,
  ended_at timestamptz,
  status text not null default 'planned'
);
create table if not exists gps_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  visit_id uuid references service_visits(id) on delete cascade,
  kind text not null check (kind in ('check_in','check_out')),
  lat numeric,
  lng numeric,
  exception_flag boolean not null default false,
  at timestamptz not null default now()
);
create table if not exists signatures (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  kind text not null check (kind in ('work_ack','invoice_approval')),
  file_id uuid references files(id) on delete set null,
  signer_name text,
  at timestamptz not null default now()
);
create table if not exists work_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  staff_id uuid references staff_profiles(id) on delete set null,
  body text not null,
  at timestamptz not null default now()
);
create table if not exists evidence_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  file_id uuid references files(id) on delete set null,
  stage text not null check (stage in ('before','during','after')),
  caption text,
  at timestamptz not null default now()
);
create table if not exists escalations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  work_order_id uuid not null references work_orders(id) on delete cascade,
  blocker_category text not null,
  evidence_file_id uuid references files(id) on delete set null,
  status text not null default 'requested',
  approver uuid,
  assignee uuid,
  verified_by uuid,
  created_at timestamptz not null default now()
);
create table if not exists maintenance_kits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  interval_hours int not null check (interval_hours in (250,500,1000)),
  version int not null default 1
);
create table if not exists service_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  machine_id uuid not null references machines(id) on delete cascade,
  kit_id uuid references maintenance_kits(id) on delete set null,
  calendar_due timestamptz,
  meter_due numeric,
  created_at timestamptz not null default now()
);

-- ---------- RLS ----------
alter table customers enable row level security;
alter table customer_contacts enable row level security;
alter table customer_sites enable row level security;
alter table machines enable row level security;
alter table meter_readings enable row level security;
alter table staff_profiles enable row level security;
alter table products enable row level security;
alter table user_roles enable row level security;
alter table audit_log enable row level security;
alter table notifications enable row level security;
alter table tenant_settings enable row level security;
alter table files enable row level security;
alter table documents enable row level security;
alter table work_orders enable row level security;
alter table service_visits enable row level security;
alter table gps_events enable row level security;
alter table signatures enable row level security;
alter table work_logs enable row level security;
alter table evidence_items enable row level security;
alter table escalations enable row level security;
alter table maintenance_kits enable row level security;
alter table service_plans enable row level security;

-- Permissive owner policies (auth.uid() comes from Supabase Auth JWT).
-- Finance/Accounting tables arrive in Phase 2 with stricter role policies.
do $$
declare t text;
begin
  for t in select unnest(array[
    'customers','customer_contacts','customer_sites','machines','meter_readings',
    'staff_profiles','products','user_roles','audit_log','notifications',
    'tenant_settings','files','documents','work_orders','service_visits',
    'gps_events','signatures','work_logs','evidence_items','escalations',
    'maintenance_kits','service_plans'
  ]) loop
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

create index if not exists machines_owner_serial on machines(owner_id, serial);
create index if not exists work_orders_owner_status on work_orders(owner_id, status, created_at desc);
create index if not exists audit_owner_at on audit_log(owner_id, at desc);
create index if not exists meter_machine_at on meter_readings(machine_id, recorded_at desc);
