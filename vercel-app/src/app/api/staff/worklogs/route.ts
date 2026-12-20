import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const CATS = new Set(["Work Performed","Labour","Travel","Waiting","Diagnosis","Parts","Blocker"]);

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, "select * from work_logs where owner_id=$1 and staff_id=$2 order by at desc limit 100", [ctx!.owner, ctx!.staffId]);
  return Response.json({ logs: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !body?.body?.trim()) return Response.json({ error: "Job and note required." }, { status: 400 });
  const cat = String(body?.category ?? "Work Performed");
  if (!CATS.has(cat)) return Response.json({ error: "Invalid category." }, { status: 400 });
  const r = await q(ctx!.owner, `insert into work_logs (owner_id, work_order_id, staff_id, body, category) values ($1,$2,$3,$4,$5) returning *`,
    [ctx!.owner, body.workOrderId, ctx!.staffId, body.body.trim(), cat]);
  await auditTransition(ctx!.owner, "work_log", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { work_order_id: body.workOrderId }, null);
  return Response.json({ log: r.rows[0] }, { status: 201 });
}
