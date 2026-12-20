-- 007: Follow-ups - promised delivery dates, payment due dates, credit notes,
-- payment reconciliation, supplier terms. Idempotent. Safe to run more than once.

alter table suppliers add column if not exists payment_terms_days integer not null default 30;
alter table purchase_orders add column if not exists expected_delivery_date date;
alter table supplier_invoices add column if not exists due_date date;
alter table supplier_invoice_payments add column if not exists reconciled boolean not null default false;
alter table supplier_invoice_payments add column if not exists reconciled_at timestamptz;
alter table supplier_invoice_payments add column if not exists reconciled_by uuid;

create table if not exists supplier_credit_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  invoice_id uuid not null references supplier_invoices(id) on delete cascade,
  amount_fils bigint not null check (amount_fils > 0),
  credit_date date not null default current_date,
  reason text not null,
  journal_ref text,
  created_by uuid,
  created_at timestamptz not null default now()
);

do $$
begin
  execute 'alter table supplier_credit_notes enable row level security';
  execute 'drop policy if exists owner_all on supplier_credit_notes';
  execute 'create policy owner_all on supplier_credit_notes for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())';
end $$;

create index if not exists supplier_credit_notes_owner_invoice on supplier_credit_notes(owner_id, invoice_id);
create index if not exists purchase_orders_owner_expected on purchase_orders(owner_id, expected_delivery_date);
create index if not exists supplier_invoices_owner_due on supplier_invoices(owner_id, due_date);
