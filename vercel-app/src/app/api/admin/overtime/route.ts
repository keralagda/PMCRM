import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const clauses = ["o.owner_id=$1"]; const vals: unknown[] = [ctx!.owner];
  if (status) { vals.push(status); clauses.push(`o.status=$${vals.length}`); }
  const r = await q(ctx!.owner, `select o.*, sp.name as staff_name, sp.employee_no, w.ref as job_ref
    from overtime_requests o
    left join staff_profiles sp on sp.id=o.staff_id
    left join work_orders w on w.id=o.job_id
    where ${clauses.join(" and ")} order by o.date desc, o.start_at desc limit 100`, vals);
  return Response.json({ overtime: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body?.id || !["approve", "reject"].includes(String(body.action))) return Response.json({ error: "Id and action (approve/reject) required." }, { status: 400 });
  if (body.action === "reject" && !String(body.reason ?? "").trim()) return Response.json({ error: "Rejection reason is required." }, { status: 400 });
  const before = await q(ctx!.owner, "select * from overtime_requests where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  const ot = before.rows[0] as Record<string, unknown>;
  if (String(ot.status) !== "Submitted") return Response.json({ error: `Cannot decide a ${ot.status} overtime request.` }, { status: 409 });

  const newStatus = body.action === "approve" ? "Approved" : "Rejected";
  await q(ctx!.owner, `update overtime_requests set status=$1, decided_by=$2, decided_at=now(), decision_reason=$3 where id=$4 and owner_id=$5`,
    [newStatus, ctx!.authUserId, body.reason ?? null, body.id, ctx!.owner]);
  await auditTransition(ctx!.owner, "overtime", String(body.id), body.action, ctx!.authUserId, { status: "Submitted" }, { status: newStatus }, body.reason ?? null);
  return Response.json({ ok: true, status: newStatus });
}
