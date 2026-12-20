-- Phase CRM Workspace: Leads, Opportunities, Quotations, Support Tickets, AMC Contracts, Activities
-- Idempotent migration. Reuses canonical customers, customer_contacts, customer_sites, machines.

create table if not exists crm_leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  company_name text not null,
  contact_name text,
  phone text,
  email text,
  emirate text,
  source text not null default 'Direct',
  interest text,
  status text not null default 'New' check (status in ('New','Contacted','Qualified','Converted','Lost')),
  lost_reason text,
  estimated_value_fils bigint not null default 0,
  assigned_to text,
  notes text,
  converted_customer_id uuid references customers(id) on delete set null,
  converted_opportunity_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  title text not null,
  customer_id uuid references customers(id) on delete set null,
  lead_id uuid references crm_leads(id) on delete set null,
  deal_type text not null default 'Service / AMC' check (deal_type in ('New Machine Sale','Used Equipment','Rental','Service / AMC','Spare Parts')),
  stage text not null default 'New' check (stage in ('New','Qualification','Site Visit / Demo','Proposal Sent','Negotiation','Won','Lost')),
  value_fils bigint not null default 0,
  probability int not null default 20 check (probability >= 0 and probability <= 100),
  expected_close_date date,
  lost_reason text,
  next_action text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists crm_quotes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  quote_no text not null,
  title text not null,
  customer_id uuid references customers(id) on delete set null,
  opportunity_id uuid references crm_opportunities(id) on delete set null,
  status text not null default 'Draft' check (status in ('Draft','Sent','Approved','Rejected','Expired')),
  valid_until date,
  subtotal_fils bigint not null default 0,
  vat_rate numeric(6,2) not null default 0,
  vat_fils bigint not null default 0,
  total_fils bigint not null default 0,
  notes text,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists crm_tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ticket_no text not null,
  subject text not null,
  customer_id uuid references customers(id) on delete set null,
  machine_id uuid references machines(id) on delete set null,
  category text not null default 'General' check (category in ('Breakdown','Maintenance','Warranty','Billing','Complaint','General')),
  priority text not null default 'normal' check (priority in ('low','normal','high','emergency')),
  status text not null default 'Open' check (status in ('Open','In Progress','Waiting Customer','Resolved','Closed')),
  description text,
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists crm_contracts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  contract_no text not null,
  title text not null,
  customer_id uuid references customers(id) on delete set null,
  coverage_type text not null default 'Full AMC' check (coverage_type in ('Full AMC','Preventive Only','Labour Only','Warranty')),
  start_date date not null,
  end_date date not null,
  value_fils bigint not null default 0,
  visits_per_year int not null default 4,
  status text not null default 'Active' check (status in ('Draft','Active','Expiring Soon','Expired','Renewed','Cancelled')),
  exclusions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists crm_activities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  customer_id uuid references customers(id) on delete set null,
  lead_id uuid references crm_leads(id) on delete set null,
  opportunity_id uuid references crm_opportunities(id) on delete set null,
  kind text not null default 'Note' check (kind in ('Call','Email','Meeting','Site Visit','WhatsApp','Note')),
  summary text not null,
  details text,
  occurred_at timestamptz not null default now(),
  created_by uuid,
  created_at timestamptz not null default now()
);

-- Enable RLS & owner isolation policies
alter table crm_leads enable row level security;
alter table crm_opportunities enable row level security;
alter table crm_quotes enable row level security;
alter table crm_tickets enable row level security;
alter table crm_contracts enable row level security;
alter table crm_activities enable row level security;

do $$
declare t text;
begin
  foreach t in array array['crm_leads','crm_opportunities','crm_quotes','crm_tickets','crm_contracts','crm_activities'] loop
    if not exists (select 1 from pg_policies where tablename = t and policyname = t || '_owner_all') then
      execute format('create policy %I on %I using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t || '_owner_all', t);
    end if;
  end loop;
end $$;

create index if not exists idx_crm_leads_owner_status on crm_leads (owner_id, status);
create index if not exists idx_crm_opps_owner_stage on crm_opportunities (owner_id, stage);
create index if not exists idx_crm_quotes_owner_status on crm_quotes (owner_id, status);
create index if not exists idx_crm_tickets_owner_status on crm_tickets (owner_id, status);
create index if not exists idx_crm_contracts_owner_status on crm_contracts (owner_id, status);
create index if not exists idx_crm_activities_owner_at on crm_activities (owner_id, occurred_at desc);
