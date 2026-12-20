import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, "select * from hazard_checklists where owner_id=$1 order by at desc limit 50", [ctx!.owner]);
  return Response.json({ checks: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId) return Response.json({ error: "Job required." }, { status: 400 });
  if (body?.hold !== undefined) {
    const r = await q(ctx!.owner, "update work_orders set safety_hold=$1, updated_at=now() where id=$2 and owner_id=$3 returning *", [!!body.hold, body.workOrderId, ctx!.owner]);
    await auditTransition(ctx!.owner, "work_order", body.workOrderId, body.hold ? "safety_hold_on" : "safety_hold_off", ctx!.authUserId, null, { hold: !!body.hold }, body.reason ?? null);
    return Response.json({ workOrder: r.rows[0] });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
