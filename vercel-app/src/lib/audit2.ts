import { q } from "@/lib/db";

/** Append-only state-transition audit in a transaction. Never throws. */
export async function auditTransition(
  ownerId: string,
  entity: string,
  entityId: string,
  action: string,
  actor: string,
  previousState?: unknown,
  newState?: unknown,
  reason?: string | null
): Promise<void> {
  try {
    await q(
      ownerId,
      `insert into audit_log (owner_id, entity, entity_id, action, actor, previous_state, new_state, reason)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8)`,
      [
        ownerId, entity, entityId, action, actor,
        previousState === undefined ? null : JSON.stringify(previousState),
        newState === undefined ? null : JSON.stringify(newState),
        reason ?? null,
      ]
    );
  } catch {}
}

export async function notifyStaff(
  ownerId: string,
  staffId: string | null,
  title: string,
  body: string,
  href: string | null
): Promise<void> {
  try {
    await q(
      ownerId,
      `insert into notifications (owner_id, title, body, staff_id, href) values ($1,$2,$3,$4,$5)`,
      [ownerId, title, body, staffId, href]
    );
  } catch {}
}
