-- 005_phase2_inventory_procurement_accounting.sql
-- Phase 2: Trading Inventory, 4-Type / 6-Stage Procurement, Double-Entry Accounting.
-- Append-only migrations. Money = fils (bigint). Times = timestamptz. No fake sample data.

-- Parts catalog scope: Maintenance parts vs Trading Inventory
alter table products add column if not exists catalog_scope text not null default 'Maintenance';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_catalog_scope_check') then
    alter table products add constraint products_catalog_scope_check
      check (catalog_scope in ('Maintenance','Trading'));
  end if;
end $$;

-- Suppliers
create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  code text not null,
  name text not null,
  contact_name text,
  phone text,
  email text,
  trn text,
  category text,
  status text not null default 'Approved' check (status in ('Approved','On Hold','Blocked')),
  notes text,
  created_at timestamptz not null default now(),
  unique (owner_id, code),
  unique (owner_id, name)
);

-- Transaction-based stock ledger. Append-only.
create table if not exists stock_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  product_id uuid not null references products(id) on delete restrict,
  sku text not null,
  qty_delta numeric not null,
  kind text not null check (kind in ('Receipt','Issue','Return','Adjustment','Reservation','Release')),
  ref_type text,
  ref_id text,
  warehouse text not null default 'Main',
  note text,
  created_by uuid,
  at timestamptz not null default now()
);

-- Active reservations: Available = On Hand (products.stock) - Active Reservations
create table if not exists stock_reservations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  product_id uuid not null references products(id) on delete cascade,
  job_id uuid references work_orders(id) on delete set null,
  qty numeric not null check (qty > 0),
  status text not null default 'Active' check (status in ('Active','Released','Consumed')),
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  released_at timestamptz
);

-- Individually serialized trading machines (anti-double-sale by unique serial + status guard)
create table if not exists trading_units (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null,
  make text,
  model text,
  serial text not null,
  year int,
  cost_fils bigint not null default 0 check (cost_fils >= 0),
  sale_price_fils bigint not null default 0 check (sale_price_fils >= 0),
  status text not null default 'In Stock' check (status in ('In Stock','Reserved','Sold')),
  sale_ref text,
  sold_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  unique (owner_id, serial)
);

-- Stage 1: Purchase Requests
create table if not exists purchase_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  requested_by uuid not null,
  requested_by_name text,
  job_id uuid references work_orders(id) on delete set null,
  justification text,
  urgency text not null default 'normal' check (urgency in ('low','normal','high','emergency')),
  status text not null default 'Submitted' check (status in ('Submitted','Approved','Rejected','Converted')),
  reason text,
  decided_by uuid,
  decided_at timestamptz,
  converted_po_id uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, ref)
);
create table if not exists purchase_request_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  request_id uuid not null references purchase_requests(id) on delete cascade,
  sku text,
  description text not null,
  qty numeric not null check (qty > 0)
);

-- Extend purchase orders: 4 types, job link, stages, tax, fulfilment, invoice status
alter table purchase_orders add column if not exists po_type text not null default 'Inventory Purchase';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'purchase_orders_po_type_check') then
    alter table purchase_orders add constraint purchase_orders_po_type_check
      check (po_type in ('Inventory Purchase','Job Material Purchase','Subcontract Service PO','Mixed PO'));
  end if;
end $$;
alter table purchase_orders add column if not exists job_id uuid references work_orders(id) on delete set null;
alter table purchase_orders add column if not exists machine_id uuid references machines(id) on delete set null;
alter table purchase_orders add column if not exists request_id uuid references purchase_requests(id) on delete set null;
alter table purchase_orders add column if not exists supplier_id uuid references suppliers(id) on delete set null;
alter table purchase_orders add column if not exists cost_centre text;
alter table purchase_orders add column if not exists subtotal_fils bigint not null default 0;
alter table purchase_orders add column if not exists vat_rate numeric not null default 0;
alter table purchase_orders add column if not exists vat_fils bigint not null default 0;
alter table purchase_orders add column if not exists stage int not null default 2;
alter table purchase_orders add column if not exists fulfilment text not null default 'Open';
alter table purchase_orders add column if not exists invoice_status text not null default 'None';
alter table purchase_orders add column if not exists notes text;
alter table purchase_orders add column if not exists approved_by uuid;
alter table purchase_orders add column if not exists approved_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'purchase_orders_fulfilment_check') then
    alter table purchase_orders add constraint purchase_orders_fulfilment_check
      check (fulfilment in ('Open','Part Received','Received','Service Accepted','Completed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'purchase_orders_invoice_status_check') then
    alter table purchase_orders add constraint purchase_orders_invoice_status_check
      check (invoice_status in ('None','Recorded','Matched','Discrepancy'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'purchase_orders_stage_check') then
    alter table purchase_orders add constraint purchase_orders_stage_check check (stage between 1 and 6);
  end if;
end $$;
create index if not exists purchase_orders_owner_created on purchase_orders(owner_id, created_at desc);

create table if not exists purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  po_id uuid not null references purchase_orders(id) on delete cascade,
  line_type text not null default 'Material' check (line_type in ('Material','Service')),
  sku text,
  description text not null,
  qty numeric not null check (qty > 0),
  unit_price_fils bigint not null default 0 check (unit_price_fils >= 0),
  received_qty numeric not null default 0 check (received_qty >= 0),
  service_done boolean not null default false,
  created_at timestamptz not null default now()
);

-- Stage 4: Goods receipt (validated receipt updates stock ledger)
create table if not exists goods_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  po_id uuid not null references purchase_orders(id) on delete cascade,
  ref text not null,
  note text,
  received_by uuid,
  received_at timestamptz not null default now(),
  unique (owner_id, ref)
);

-- Stage 5: Supplier invoice and 3-way match
create table if not exists supplier_invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  po_id uuid not null references purchase_orders(id) on delete cascade,
  supplier_invoice_no text not null,
  subtotal_fils bigint not null default 0 check (subtotal_fils >= 0),
  vat_fils bigint not null default 0 check (vat_fils >= 0),
  total_fils bigint not null default 0 check (total_fils >= 0),
  status text not null default 'Recorded' check (status in ('Recorded','Matched','Discrepancy')),
  match_note text,
  recorded_by uuid,
  recorded_at timestamptz not null default now(),
  matched_by uuid,
  matched_at timestamptz,
  unique (owner_id, po_id, supplier_invoice_no)
);

-- Double-entry ledger
create table if not exists journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  ref text not null,
  entry_date date not null default current_date,
  memo text,
  source_type text,
  source_id text,
  cost_centre text,
  job_id uuid references work_orders(id) on delete set null,
  status text not null default 'Posted' check (status in ('Posted','Reversed')),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, ref)
);
create table if not exists journal_lines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  entry_id uuid not null references journal_entries(id) on delete cascade,
  account_code text not null,
  debit_fils bigint not null default 0 check (debit_fils >= 0),
  credit_fils bigint not null default 0 check (credit_fils >= 0),
  cost_centre text,
  job_id uuid,
  check (debit_fils > 0 or credit_fils > 0)
);

-- Stage 6: Job revenue, recognized job costs, budgets
create table if not exists job_revenues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  job_id uuid not null references work_orders(id) on delete cascade,
  description text,
  invoice_ref text,
  amount_fils bigint not null check (amount_fils > 0),
  vat_fils bigint not null default 0 check (vat_fils >= 0),
  recognized_at date not null default current_date,
  created_by uuid,
  created_at timestamptz not null default now()
);
-- Unique (source_type, source_id) prevents double counting the same invoice or expense.
create table if not exists job_costs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  job_id uuid not null references work_orders(id) on delete cascade,
  source_type text not null check (source_type in ('Supplier Invoice','Expense','Manual')),
  source_id text not null,
  description text,
  amount_fils bigint not null check (amount_fils > 0),
  recognized_at date not null default current_date,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, source_type, source_id)
);
create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  cost_centre text not null,
  period text not null,
  amount_fils bigint not null default 0 check (amount_fils >= 0),
  note text,
  created_at timestamptz not null default now(),
  unique (owner_id, cost_centre, period)
);

-- RLS on all new tables (owner_all), same pattern as earlier migrations
do $$
declare t text;
begin
  for t in select unnest(array[
    'suppliers','stock_ledger','stock_reservations','trading_units',
    'purchase_requests','purchase_request_items','purchase_order_lines',
    'goods_receipts','supplier_invoices','journal_entries','journal_lines',
    'job_revenues','job_costs','budgets'
  ]) loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

create index if not exists stock_ledger_owner_at on stock_ledger(owner_id, at desc);
create index if not exists stock_ledger_product on stock_ledger(owner_id, product_id);
create index if not exists stock_reservations_owner_status on stock_reservations(owner_id, status);
create index if not exists supplier_invoices_owner_po on supplier_invoices(owner_id, po_id);
create index if not exists journal_entries_owner_date on journal_entries(owner_id, entry_date desc);
create index if not exists journal_lines_owner_entry on journal_lines(owner_id, entry_id);
create index if not exists job_costs_owner_job on job_costs(owner_id, job_id);
create index if not exists job_revenues_owner_job on job_revenues(owner_id, job_id);
