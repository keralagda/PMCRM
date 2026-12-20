import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";
const TRIGGERS = ["work_order.created","visit.arrived","work_order.submitted","expense.submitted","overtime.submitted","referral.submitted","approval.decided","cron.daily"];
// Hard-coded guardrails: workflows cannot bypass safety holds, RBAC, or mandatory approvals (V)
const FORBIDDEN = ["bypass_safety_hold","bypass_rbac","skip_financial_approval","auto_approve"];

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const r = await q(ctx!.owner, "select * from workflows where owner_id=$1 order by created_at desc", [ctx!.owner]);
  return Response.json({ workflows: r.rows, triggers: TRIGGERS, guardrails: ["Cannot bypass safety holds.", "Cannot bypass RBAC.", "Cannot skip mandatory financial approvals.", "No auto-approval steps."] });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "create") {
    if (!body.name) return Response.json({ error: "Workflow name required." }, { status: 400 });
    const steps = Array.isArray(body.steps) ? body.steps : [];
    if (steps.some((s: Record<string, unknown>) => FORBIDDEN.includes(String(s?.action ?? "")))) {
      return Response.json({ error: "Workflow uses a forbidden action. Guardrails cannot be bypassed." }, { status: 403 });
    }
    const r = await q(ctx!.owner, "insert into workflows (owner_id, name, triggers, steps) values ($1,$2,$3::jsonb,$4::jsonb) returning *", [ctx!.owner, body.name, JSON.stringify(body.triggers ?? {}), JSON.stringify(steps)]);
    await auditTransition(ctx!.owner, "workflow", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { name: body.name }, null);
    return Response.json({ workflow: r.rows[0] }, { status: 201 });
  }
  if (body?.op === "set_status") {
    if (!["Draft","Active","Paused"].includes(String(body.status))) return Response.json({ error: "Invalid status." }, { status: 400 });
    const r = await q(ctx!.owner, "update workflows set status=$1 where id=$2 and owner_id=$3 returning *", [body.status, body.id, ctx!.owner]);
    await auditTransition(ctx!.owner, "workflow", String(body.id), `status_${body.status}`, ctx!.authUserId, null, { status: body.status }, null);
    return Response.json({ workflow: r.rows[0] });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
