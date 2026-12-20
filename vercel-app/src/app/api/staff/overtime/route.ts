import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const r = await q(ctx!.owner, "select * from overtime_requests where owner_id=$1 and staff_id=$2 order by date desc limit 50", [ctx!.owner, ctx!.staffId]);
  return Response.json({ overtime: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.date || !body?.startAt || !body?.endAt || !body?.justification?.trim()) return Response.json({ error: "Date, start, end and justification required." }, { status: 400 });
  // Overlap rejection
  const clash = await q(ctx!.owner, `select id from overtime_requests
    where owner_id=$1 and staff_id=$2 and status in ('Submitted','Approved','Completed')
    and start_at < $3::timestamptz and end_at > $4::timestamptz limit 1`,
    [ctx!.owner, ctx!.staffId, body.endAt, body.startAt]);
  if (clash.rows[0]) return Response.json({ error: "Overlapping overtime shift exists." }, { status: 409 });
  const r = await q(ctx!.owner, `insert into overtime_requests (owner_id, staff_id, job_id, date, start_at, end_at, justification, status)
    values ($1,$2,nullif($3,'')::uuid,$4,$5,$6,$7,'Submitted') returning *`,
    [ctx!.owner, ctx!.staffId, body.jobId ?? "", body.date, body.startAt, body.endAt, body.justification.trim()]);
  await auditTransition(ctx!.owner, "overtime", String((r.rows[0] as Record<string, unknown>).id), "submitted", ctx!.authUserId, null, { date: body.date }, null);
  return Response.json({ overtime: r.rows[0] }, { status: 201 });
}

export async function PATCH(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.id || !["Draft","Submitted","Approved","Rejected","Completed","Reconciled"].includes(String(body.status))) return Response.json({ error: "Id and valid status required." }, { status: 400 });
  const r = await q(ctx!.owner, "update overtime_requests set status=$1 where id=$2 and owner_id=$3 and staff_id=$4 returning *", [body.status, body.id, ctx!.owner, ctx!.staffId]);
  if (!r.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  await auditTransition(ctx!.owner, "overtime", body.id, "status", ctx!.authUserId, null, { status: body.status }, null);
  return Response.json({ overtime: r.rows[0] });
}
