import { getStaffContext, type StaffContext } from "@/lib/auth-field";

/**
 * Admin context (V design). SUPER_ADMIN and ADMIN only.
 * Layout guard returns 403 for all other roles (V spec).
 */
export async function getAdminContext(): Promise<StaffContext | null> {
  const ctx = await getStaffContext();
  if (!ctx) return null;
  if (ctx.role !== "admin" && ctx.role !== "super_admin") return null;
  return ctx;
}

export function guardAdmin(ctx: StaffContext | null): Response | null {
  if (!ctx) {
    const staff = null;
    void staff;
    return Response.json({ error: "Forbidden." }, { status: 403 });
  }
  if (ctx.role !== "admin" && ctx.role !== "super_admin") return Response.json({ error: "Forbidden." }, { status: 403 });
  return null;
}

// True 403 helper for unauthenticated admin access (spec: 403, not 401/redirect)
export async function requireAdmin(): Promise<{ ctx: StaffContext | null; denied: Response | null }> {
  const ctx = await getStaffContext();
  if (!ctx || (ctx.role !== "admin" && ctx.role !== "super_admin")) {
    return { ctx: null, denied: Response.json({ error: "Forbidden." }, { status: 403 }) };
  }
  return { ctx, denied: null };
}
