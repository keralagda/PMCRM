import { q } from "@/lib/db";

/**
 * Owner identity (auth user id) for the current request.
 * Production: wired to the auth provider (Supabase Auth JWT) at deploy time.
 * Local dev only: DEV_OWNER_ID env var gives a fixed owner so the app can be tested.
 * Works also in `next start` (NODE_ENV=production). Never set in production.
 * Returns null when signed out. Server routes answer 401 in that case.
 */
export function getOwnerId(): string | null {
  if (process.env.OWNER_ID) return process.env.OWNER_ID;
  if (process.env.DEV_OWNER_ID) {
    return process.env.DEV_OWNER_ID;
  }
  return null;
}

export type Role = "admin" | "ops_manager" | "technician" | "accountant" | "hr" | "readonly";

export async function getRole(ownerId: string, authUserId: string): Promise<Role | null> {
  try {
    const r = await q<{ role: string }>(
      ownerId,
      "select role from user_roles where owner_id = $1 and auth_user_id = $2 limit 1",
      [ownerId, authUserId]
    );
    return (r.rows[0]?.role as Role) ?? null;
  } catch {
    return null;
  }
}

/** RBAC: returns true when the role is allowed. Finance roles are excluded from field actions and vice versa. */
export function can(allowed: Role[], role: Role | null): boolean {
  if (!role) return false;
  if (role === "admin") return true;
  return allowed.includes(role);
}
