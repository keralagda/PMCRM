-- 010_attendance_correction_decisions.sql
-- Adds admin decision columns to attendance_corrections.
-- Idempotent: safe to re-run.

alter table attendance_corrections
  add column if not exists decided_by uuid,
  add column if not exists decided_at timestamptz,
  add column if not exists decision_reason text;
