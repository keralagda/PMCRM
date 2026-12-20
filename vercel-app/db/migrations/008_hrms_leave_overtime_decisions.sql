-- 008_hrms_leave_overtime_decisions.sql
-- Adds admin decision columns to leave_requests and overtime_requests.
-- Idempotent: safe to re-run.

alter table leave_requests
  add column if not exists decided_by uuid,
  add column if not exists decided_at timestamptz,
  add column if not exists decision_reason text;

alter table overtime_requests
  add column if not exists decided_by uuid,
  add column if not exists decided_at timestamptz,
  add column if not exists decision_reason text;

-- RLS already enabled on both tables in 003; nothing to change.
