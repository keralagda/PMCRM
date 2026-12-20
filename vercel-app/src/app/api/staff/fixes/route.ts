import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";
const STATUSES = new Set(["Identified","In Progress","Waiting for Parts","Fixed","Awaiting Verification"]);

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !body?.symptom?.trim()) return Response.json({ error: "Job and symptom required." }, { status: 400 });
  const r = await q(ctx!.owner, `insert into fixes (owner_id, work_order_id, symptom, tests_performed, suspected_cause, root_cause, status)
    values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [ctx!.owner, body.workOrderId, body.symptom.trim(), body.tests ?? "", body.suspected ?? null, body.rootCause ?? null, STATUSES.has(String(body.status)) ? body.status : "Identified"]);
  await auditTransition(ctx!.owner, "fix", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { status: body.status ?? "Identified" }, null);
  return Response.json({ fix: r.rows[0] }, { status: 201 });
}

export async function PATCH(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.id || !STATUSES.has(String(body.status))) return Response.json({ error: "Id and valid status required." }, { status: 400 });
  const before = await q<{ status: string }>(ctx!.owner, "select status from fixes where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  const r = await q(ctx!.owner, "update fixes set status=$1, root_cause=coalesce($2, root_cause) where id=$3 and owner_id=$4 returning *", [body.status, body.rootCause ?? null, body.id, ctx!.owner]);
  await auditTransition(ctx!.owner, "fix", body.id, "status", ctx!.authUserId, { status: before.rows[0].status }, { status: body.status }, null);
  return Response.json({ fix: r.rows[0] });
}
