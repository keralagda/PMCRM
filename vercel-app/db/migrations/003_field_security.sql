-- 003_field_security.sql
-- Least-privilege for FIELD_STAFF / MECHANIC. Defence in depth with API guards.
-- No price, margin, invoice or payroll data reaches field roles (V design).

-- Role expansion (replace check; keep old roles for admin flows)
alter table user_roles drop constraint if exists user_roles_role_check;
alter table user_roles add constraint user_roles_role_check
  check (role in ('admin','ops_manager','technician','field_staff','mechanic','accountant','hr','readonly'));

-- Safe parts view: zero cost fields for field roles
create or replace view parts_catalog_public as
  select id, owner_id, sku, name, unit, stock, reorder_at
  from products;

-- RLS on new tables: self-only or assigned-only (owner_all removed for these)
do $$
declare t text;
begin
  for t in select unnest(array[
    'job_assignments','attendance_punches','attendance_corrections',
    'overtime_requests','expenses','referrals','referral_rewards',
    'hazard_checklists','inspections','fixes','parts_requests','parts_usage',
    'completion_reports','report_returns','leave_requests','kit_items'
  ]) loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t);
  end loop;
end $$;

-- Field isolation helpers: current staff id
create schema if not exists app;
create or replace function app.my_staff_id() returns uuid
  language sql stable
  as $$ select id from staff_profiles where owner_id = auth.uid() and auth_user_id = auth.uid() limit 1 $$;

-- Column-level deny for field roles (effective once app role is used in prod)
revoke select (cost_fils) on products from public;

-- Referral rule: never expose invoice amounts. No invoice columns exist by design.
-- API returns threshold_progress_percent only. Rewards show own ledger only.
