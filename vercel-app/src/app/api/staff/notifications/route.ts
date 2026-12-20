import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, `select id, title, body, is_read, href, created_at from notifications
    where owner_id=$1 and (staff_id is null or staff_id=$2) order by created_at desc limit 50`, [ctx!.owner, ctx!.staffId]);
  const unread = (r.rows as Record<string, unknown>[]).filter((n) => !n.is_read).length;
  return Response.json({ notifications: r.rows, unread });
}

export async function PATCH(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (body?.markAll) {
    await q(ctx!.owner, "update notifications set is_read=true where owner_id=$1 and (staff_id is null or staff_id=$2)", [ctx!.owner, ctx!.staffId]);
    return Response.json({ ok: true });
  }
  if (!body?.id) return Response.json({ error: "Id required." }, { status: 400 });
  await q(ctx!.owner, "update notifications set is_read=true where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  return Response.json({ ok: true });
}
