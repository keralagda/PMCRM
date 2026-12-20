-- 009_referral_reward_lifecycle.sql
-- Adds approve/settle/reverse lifecycle columns to referral_rewards.
-- Idempotent: safe to re-run.

alter table referral_rewards
  add column if not exists decided_by uuid,
  add column if not exists decided_at timestamptz,
  add column if not exists decision_reason text,
  add column if not exists settled_by uuid,
  add column if not exists settled_at timestamptz,
  add column if not exists settlement_ref text,
  add column if not exists reversed_by uuid,
  add column if not exists reversed_at timestamptz,
  add column if not exists reversal_reason text;

alter table referral_rewards drop constraint if exists referral_rewards_status_check;
alter table referral_rewards add constraint referral_rewards_status_check
  check (status in ('Pending','Approved','Paid','Reversed'));

-- RLS already enabled on referral_rewards in 003; nothing to change.
