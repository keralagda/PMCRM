-- 006: Payment tracking for matched supplier invoices.
-- Idempotent. Safe to run more than once.

create table if not exists supplier_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  invoice_id uuid not null references supplier_invoices(id) on delete cascade,
  amount_fils bigint not null check (amount_fils > 0),
  payment_date date not null default current_date,
  method text not null default 'Bank Transfer' check (method in ('Bank Transfer','Cash','Cheque','Card','Other')),
  reference text,
  note text,
  journal_ref text,
  created_by uuid,
  created_at timestamptz not null default now()
);

do $$
begin
  execute 'alter table supplier_invoice_payments enable row level security';
  execute 'drop policy if exists owner_all on supplier_invoice_payments';
  execute 'create policy owner_all on supplier_invoice_payments for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())';
end $$;

create index if not exists supplier_invoice_payments_owner_invoice on supplier_invoice_payments(owner_id, invoice_id);
create index if not exists supplier_invoice_payments_owner_date on supplier_invoice_payments(owner_id, payment_date desc);
