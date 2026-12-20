import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const RESULTS = new Set(["Pass","Fail","Needs Attention","N/A"]);

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !body?.item?.trim() || !RESULTS.has(String(body?.result))) return Response.json({ error: "Work order, item and valid result required." }, { status: 400 });
  let fixId: string | null = null;
  if (body.result === "Fail" || body.result === "Needs Attention") {
    const f = await q(ctx!.owner, `insert into fixes (owner_id, work_order_id, symptom) values ($1,$2,$3) returning id`,
      [ctx!.owner, body.workOrderId, `${body.item}: ${body.notes ?? "flagged"}`]);
    fixId = String((f.rows[0] as Record<string, unknown>).id);
  }
  const r = await q(ctx!.owner, `insert into inspections (owner_id, work_order_id, template_version, item, result, measurement, measurement_unit, notes, photo_file_id, fix_id)
    values ($1,$2,$3,$4,$5,nullif($6,'')::numeric,$7,$8,nullif($9,'')::uuid,nullif($10,'')::uuid) returning *`,
    [ctx!.owner, body.workOrderId, body.templateVersion ?? 1, body.item.trim(), body.result, body.measurement ?? "", body.measurementUnit ?? null, body.notes ?? null, body.photoFileId ?? "", fixId ?? ""]);
  await auditTransition(ctx!.owner, "inspection", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { result: body.result, fixId }, null);
  return Response.json({ inspection: r.rows[0], fixId }, { status: 201 });
}
