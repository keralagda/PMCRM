import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  if (!ctx!.staffId) return Response.json({ error: "No staff profile." }, { status: 400 });
  const r = await q(ctx!.owner, "select * from leave_requests where owner_id=$1 and staff_id=$2 order by from_date desc limit 50", [ctx!.owner, ctx!.staffId]);
  return Response.json({ leave: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  if (!ctx!.staffId) return Response.json({ error: "No staff profile." }, { status: 400 });
  const body = await req.json().catch(() => null);
  if (!body?.fromDate || !body?.toDate || !String(body?.reason ?? "").trim()) return Response.json({ error: "From date, to date and reason required." }, { status: 400 });
  const from = new Date(String(body.fromDate));
  const to = new Date(String(body.toDate));
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return Response.json({ error: "Invalid dates." }, { status: 400 });
  if (to < from) return Response.json({ error: "To date must be on or after from date." }, { status: 400 });
  const r = await q(ctx!.owner, `insert into leave_requests (owner_id, staff_id, from_date, to_date, reason, status)
    values ($1,$2,$3,$4,$5,'Pending') returning *`,
    [ctx!.owner, ctx!.staffId, body.fromDate, body.toDate, String(body.reason).trim()]);
  await auditTransition(ctx!.owner, "leave_request", String((r.rows[0] as Record<string, unknown>).id), "submitted", ctx!.authUserId, null, { from: body.fromDate, to: body.toDate }, null);
  return Response.json({ leave: r.rows[0] }, { status: 201 });
}
