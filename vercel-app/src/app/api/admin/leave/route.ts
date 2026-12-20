import { q, tx } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const clauses = ["lr.owner_id=$1"]; const vals: unknown[] = [ctx!.owner];
  if (status) { vals.push(status); clauses.push(`lr.status=$${vals.length}`); }
  const r = await q(ctx!.owner, `select lr.*, sp.name as staff_name, sp.employee_no
    from leave_requests lr left join staff_profiles sp on sp.id=lr.staff_id
    where ${clauses.join(" and ")} order by lr.created_at desc limit 100`, vals);
  return Response.json({ leave: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body?.id || !["approve", "reject"].includes(String(body.action))) return Response.json({ error: "Id and action (approve/reject) required." }, { status: 400 });
  if (body.action === "reject" && !String(body.reason ?? "").trim()) return Response.json({ error: "Rejection reason is required." }, { status: 400 });
  const before = await q(ctx!.owner, "select * from leave_requests where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  const lr = before.rows[0] as Record<string, unknown>;
  if (String(lr.status) !== "Pending") return Response.json({ error: `Cannot decide a ${lr.status} leave request.` }, { status: 409 });

  const newStatus = body.action === "approve" ? "Approved" : "Rejected";
  await tx(ctx!.owner, async (c) => {
    await c.query(`update leave_requests set status=$1, decided_by=$2, decided_at=now(), decision_reason=$3 where id=$4 and owner_id=$5`,
      [newStatus, ctx!.authUserId, body.reason ?? null, body.id, ctx!.owner]);
    if (body.action === "approve") {
      // subtract days from leave balance
      const from = new Date(String(lr.from_date));
      const to = new Date(String(lr.to_date));
      const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
      await c.query(`update staff_profiles set leave_balance = greatest(0, coalesce(leave_balance,0) - $1) where id=$2 and owner_id=$3`,
        [days, lr.staff_id, ctx!.owner]);
    }
  });
  await auditTransition(ctx!.owner, "leave_request", String(body.id), body.action, ctx!.authUserId, { status: "Pending" }, { status: newStatus }, body.reason ?? null);
  return Response.json({ ok: true, status: newStatus });
}
