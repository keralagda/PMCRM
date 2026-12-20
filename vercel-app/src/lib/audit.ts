import { q } from "@/lib/db";

/** Append-only audit write. Never throws into the request path. */
export async function audit(
  ownerId: string,
  entity: string,
  entityId: string,
  action: string,
  actor: string
): Promise<void> {
  try {
    await q(
      ownerId,
      "insert into audit_log (owner_id, entity, entity_id, action, actor) values ($1,$2,$3,$4,$5)",
      [ownerId, entity, entityId, action, actor]
    );
  } catch {
    // Audit failure must not break the user action; logs still record the attempt.
  }
}

export async function notify(
  ownerId: string,
  title: string,
  body: string
): Promise<void> {
  try {
    await q(
      ownerId,
      "insert into notifications (owner_id, title, body) values ($1,$2,$3)",
      [ownerId, title, body]
    );
  } catch {
    // Same rule as audit: never throw.
  }
}
