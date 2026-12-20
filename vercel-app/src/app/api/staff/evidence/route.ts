import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const STAGES = new Set(["before","during","after","defect","test_result","nameplate"]);

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, `select e.*, f.name as file_name from evidence_items e left join files f on f.id=e.file_id
    where e.owner_id=$1 order by e.at desc limit 100`, [ctx!.owner]);
  return Response.json({ evidence: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !STAGES.has(String(body?.stage))) return Response.json({ error: "Job and valid stage required (before/during/after/defect/test_result/nameplate)." }, { status: 400 });
  const r = await q(ctx!.owner, `insert into evidence_items (owner_id, work_order_id, file_id, stage, caption)
    values ($1,$2,nullif($3,'')::uuid,$4,$5) returning *`,
    [ctx!.owner, body.workOrderId, body.fileId ?? "", body.stage, body.caption ?? null]);
  await auditTransition(ctx!.owner, "evidence", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { stage: body.stage }, null);
  return Response.json({ item: r.rows[0] }, { status: 201 });
}
