import { q, tx } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition, notifyStaff } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const clauses = ["ac.owner_id=$1"]; const vals: unknown[] = [ctx!.owner];
  if (status) { vals.push(status); clauses.push(`ac.status=$${vals.length}`); }
  const r = await q(ctx!.owner, `select ac.*, sp.name as staff_name, sp.employee_no,
    ap.kind as punch_kind, ap.at as punch_at, ap.status as punch_status, ap.exception_reason
    from attendance_corrections ac
    join staff_profiles sp on sp.id=ac.staff_id
    left join attendance_punches ap on ap.id=ac.punch_id
    where ${clauses.join(" and ")} order by ac.created_at desc limit 100`, vals);
  return Response.json({ corrections: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!body?.id || !["approve", "reject"].includes(String(body.action))) return Response.json({ error: "Id and action (approve/reject) required." }, { status: 400 });
  if (body.action === "reject" && !String(body.reason ?? "").trim()) return Response.json({ error: "Rejection reason is required." }, { status: 400 });
  const before = await q(ctx!.owner, "select * from attendance_corrections where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  const c = before.rows[0] as Record<string, unknown>;
  if (String(c.status) !== "Pending") return Response.json({ error: `Cannot decide a ${c.status} correction.` }, { status: 409 });

  const newStatus = body.action === "approve" ? "Approved" : "Rejected";
  const reason = String(body.reason ?? "").trim() || null;
  await tx(ctx!.owner, async (cl) => {
    await cl.query(`update attendance_corrections set status=$1, decided_by=$2, decided_at=now(), decision_reason=$3 where id=$4 and owner_id=$5`,
      [newStatus, ctx!.authUserId, reason, body.id, ctx!.owner]);
    if (body.action === "approve" && c.punch_id) {
      await cl.query("update attendance_punches set status='VERIFIED' where id=$1 and owner_id=$2", [c.punch_id, ctx!.owner]);
    }
  });
  await auditTransition(ctx!.owner, "attendance_correction", String(body.id), body.action, ctx!.authUserId, { status: "Pending" }, { status: newStatus }, reason);
  await notifyStaff(ctx!.owner, String(c.staff_id), body.action === "approve" ? "Attendance correction approved" : "Attendance correction rejected",
    reason ?? "", "/staff/attendance");
  return Response.json({ ok: true, status: newStatus });
}
