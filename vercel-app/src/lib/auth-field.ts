import { q } from "@/lib/db";
import { getOwnerId, type Role } from "@/lib/auth";
import { supabaseConfigured, verifySupabaseUser, getAccessToken, productionOwner } from "@/lib/auth-supabase";

/**
 * Field staff context (V design).
 * Supabase Auth (recommended): replace getOwnerId with JWT verify at deploy.
 * Local dev: DEV_OWNER_ID + user_roles row decide the role.
 */
export type FieldRole = Role | "field_staff" | "mechanic" | "super_admin";

export type StaffContext = {
  owner: string;
  authUserId: string;
  role: FieldRole;
  staffId: string | null;
  staffName: string | null;
};

export async function getStaffContext(): Promise<StaffContext | null> {
  // Production: verified Supabase login required. Dev stub is ignored here.
  if (supabaseConfigured()) {
    const owner = productionOwner();
    if (!owner) return null;
    const token = await getAccessToken();
    if (!token) return null;
    const user = await verifySupabaseUser(token);
    if (!user) return null;
    const authUserId = user.id;
    let role: FieldRole | null = null;
    try {
      const r = await q<{ role: string }>(owner, "select role from user_roles where owner_id=$1 and auth_user_id=$2 limit 1", [owner, authUserId]);
      role = (r.rows[0]?.role as FieldRole) ?? null;
    } catch { return null; }
    if (!role) return null;
    let staffId: string | null = null;
    let staffName: string | null = null;
    try {
      const s = await q<{ id: string; name: string }>(owner, "select id, name from staff_profiles where owner_id=$1 and auth_user_id=$2 limit 1", [owner, authUserId]);
      staffId = s.rows[0]?.id ?? null;
      staffName = s.rows[0]?.name ?? null;
    } catch {}
    return { owner, authUserId, role, staffId, staffName };
  }
  const owner = getOwnerId();
  if (!owner) return null;
  const authUserId = process.env.DEV_AUTH_USER_ID ?? owner;
  let role: FieldRole | null = null;
  try {
    const r = await q<{ role: string }>(
      owner,
      "select role from user_roles where owner_id=$1 and auth_user_id=$2 limit 1",
      [owner, authUserId]
    );
    role = (r.rows[0]?.role as FieldRole) ?? null;
  } catch { return null; }
  if (!role) return null;
  let staffId: string | null = null;
  let staffName: string | null = null;
  try {
    const s = await q<{ id: string; name: string }>(
      owner,
      "select id, name from staff_profiles where owner_id=$1 and auth_user_id=$2 limit 1",
      [owner, authUserId]
    );
    staffId = s.rows[0]?.id ?? null;
    staffName = s.rows[0]?.name ?? null;
  } catch {}
  // Self-heal: create staff profile for dev if missing
  if (!staffId) {
    try {
      const ins = await q<{ id: string; name: string }>(
        owner,
        `insert into staff_profiles (owner_id, name, role, auth_user_id)
         values ($1,$2,$3,$4) returning id, name`,
        [owner, "Field Staff", role, authUserId]
      );
      staffId = ins.rows[0]?.id ?? null;
      staffName = ins.rows[0]?.name ?? null;
    } catch {}
  }
  return { owner, authUserId, role, staffId, staffName };
}

export function isFieldRole(role: FieldRole | null): boolean {
  return role === "field_staff" || role === "mechanic" || role === "technician";
}

export function isPrivilegedRole(role: FieldRole | null): boolean {
  return role === "admin" || role === "super_admin" || role === "ops_manager";
}

/** Least-privilege guard: field roles never read finance. */
export function guardFinance(ctx: StaffContext | null): Response | null {
  if (!ctx) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (isFieldRole(ctx.role)) return Response.json({ error: "Forbidden." }, { status: 403 });
  return null;
}

export function guardStaff(ctx: StaffContext | null): Response | null {
  if (!ctx) return Response.json({ error: "Not signed in." }, { status: 401 });
  if (ctx.role === "readonly") return Response.json({ error: "Forbidden." }, { status: 403 });
  return null;
}
