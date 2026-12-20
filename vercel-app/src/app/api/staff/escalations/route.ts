import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition, notifyStaff } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const CATS = new Set(["Specialist Expertise Needed","Missing Parts","Special Tools Required","Site Access Denied","Customer Approval Needed","Safety Hazard","Repeat Unresolved Failure"]);

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, `select e.*, w.ref from escalations e left join work_orders w on w.id=e.work_order_id
    where e.owner_id=$1 order by e.created_at desc limit 50`, [ctx!.owner]);
  return Response.json({ escalations: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !CATS.has(String(body?.category))) return Response.json({ error: "Job and blocker category required." }, { status: 400 });
  const r = await q(ctx!.owner, `insert into escalations (owner_id, work_order_id, blocker_category, diagnostics, urgency, requested_action, evidence_file_id)
    values ($1,$2,$3,$4,$5,$6,nullif($7,'')::uuid) returning *`,
    [ctx!.owner, body.workOrderId, body.category, body.diagnostics ?? "", body.urgency ?? "normal", body.requestedAction ?? null, body.evidenceFileId ?? ""]);
  // Keep parent job open; mark escalation, never close or delete progress
  await q(ctx!.owner, "update work_orders set visit_state='ESCALATION_REQUESTED', blocked_reason=$1, updated_at=now() where id=$2 and owner_id=$3", [body.category, body.workOrderId, ctx!.owner]);
  await auditTransition(ctx!.owner, "work_order", body.workOrderId, "escalation_requested", ctx!.authUserId, { visit_state: "open" }, { visit_state: "ESCALATION_REQUESTED" }, body.category);
  await notifyStaff(ctx!.owner, null, "Expert help requested", `${body.category} — ${body.diagnostics ?? ""}`, `/jobs/${body.workOrderId}`);
  return Response.json({ escalation: r.rows[0] }, { status: 201 });
}
