import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

const KINDS = new Set(["CHECK_IN", "CHECK_OUT", "BREAK_START", "BREAK_END"]);

export async function GET() {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { owner, staffId } = ctx!;
  if (!staffId) return Response.json({ punches: [], grossMinutes: 0, netMinutes: 0, labourMinutes: 0 });
  const punches = await q(owner, "select id, kind, status, exception_reason, selfie_file_id, at from attendance_punches where owner_id=$1 and staff_id=$2 order by at desc limit 100", [owner, staffId]);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const today = await q(owner, "select kind, at from attendance_punches where owner_id=$1 and staff_id=$2 and at >= $3 order by at asc", [owner, staffId, todayStart.toISOString()]);
  const weekStart = new Date(Date.now() - 7 * 86400000).toISOString();
  const week = await q(owner, "select kind, at from attendance_punches where owner_id=$1 and staff_id=$2 and at >= $3 order by at asc", [owner, staffId, weekStart]);
  function spans(rows: Record<string, unknown>[]): { gross: number; breakMin: number } {
    let gross = 0; let br = 0; let inAt: number | null = null; let breakAt: number | null = null;
    for (const p of rows) {
      const t = new Date(String(p.at)).getTime();
      if (p.kind === "CHECK_IN") inAt = t;
      if (p.kind === "BREAK_START") breakAt = t;
      if (p.kind === "BREAK_END" && breakAt) { br += t - breakAt; breakAt = null; }
      if (p.kind === "CHECK_OUT" && inAt) { gross += t - inAt; inAt = null; }
    }
    if (inAt) gross += Date.now() - inAt;
    return { gross: Math.round(gross / 60000), breakMin: Math.round(br / 60000) };
  }
  const t = spans(today.rows as Record<string, unknown>[]);
  const w = spans(week.rows as Record<string, unknown>[]);
  const labour = await q(owner, "select coalesce(sum(extract(epoch from (ended_at - started_at))),0)::int as secs from service_visits where owner_id=$1 and tech_staff_id=$2 and started_at is not null and ended_at is not null and started_at >= $3", [owner, staffId, todayStart.toISOString()]);
  const labourMinutes = Math.round(Number((labour.rows[0] as Record<string, unknown>)?.secs ?? 0) / 60);
  const corrections = await q(owner, "select ac.id, ac.punch_id, ac.reason, ac.status, ac.decision_reason, ac.created_at, ap.kind as punch_kind, ap.at as punch_at from attendance_corrections ac left join attendance_punches ap on ap.id=ac.punch_id where ac.owner_id=$1 and ac.staff_id=$2 order by ac.created_at desc limit 50", [owner, staffId]);
  return Response.json({ punches: punches.rows, corrections: corrections.rows, grossMinutes: t.gross, netMinutes: t.gross - t.breakMin, weekGrossMinutes: w.gross, weekNetMinutes: w.gross - w.breakMin, labourMinutes });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { owner, staffId } = ctx!;
  if (!staffId) return Response.json({ error: "No staff profile." }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (body?.correction) {
    const reason = String(body?.reason ?? "").trim();
    if (!reason) return Response.json({ error: "Correction reason is required." }, { status: 400 });
    const punchId = String(body?.punchId ?? "").trim() || null;
    if (punchId) {
      const p = await q(owner, "select 1 from attendance_punches where id=$1 and owner_id=$2 and staff_id=$3 limit 1", [punchId, owner, staffId]);
      if (!p.rows[0]) return Response.json({ error: "Punch not found." }, { status: 404 });
    }
    const r = await q(owner, `insert into attendance_corrections (owner_id, staff_id, punch_id, reason, status) values ($1,$2,$3,$4,'Pending') returning *`, [owner, staffId, punchId, reason]);
    await auditTransition(owner, "attendance_correction", String((r.rows[0] as Record<string, unknown>).id), "submitted", ctx!.authUserId, null, { punchId }, reason);
    return Response.json({ correction: r.rows[0] }, { status: 201 });
  }
  const kind = String(body?.kind ?? "");
  if (!KINDS.has(kind)) return Response.json({ error: "Invalid punch kind." }, { status: 400 });
  const status = body?.exception ? "EXCEPTION_PENDING" : "VERIFIED";
  if (status === "EXCEPTION_PENDING" && !body?.reason) return Response.json({ error: "Exception reason is required." }, { status: 400 });
  // Block double check-in without check-out
  const last = await q<{ kind: string }>(owner, "select kind from attendance_punches where owner_id=$1 and staff_id=$2 order by at desc limit 1", [owner, staffId]);
  const lastKind = last.rows[0]?.kind ?? null;
  const onDuty = lastKind === "CHECK_IN" || lastKind === "BREAK_START" || lastKind === "BREAK_END";
  if (kind === "CHECK_IN" && onDuty) return Response.json({ error: "Already checked in." }, { status: 409 });
  if ((kind === "CHECK_OUT" || kind === "BREAK_START" || kind === "BREAK_END") && !onDuty) return Response.json({ error: "Not checked in." }, { status: 409 });
  const r = await q(
    owner,
    `insert into attendance_punches (owner_id, staff_id, kind, status, exception_reason, selfie_file_id)
     values ($1,$2,$3,$4,$5,nullif($6,'')::uuid) returning *`,
    [owner, staffId, kind, status, body?.reason ?? null, body?.selfieFileId ?? ""]
  );
  await auditTransition(owner, "attendance_punch", String((r.rows[0] as Record<string, unknown>).id), kind, ctx!.authUserId, { kind: "none" }, { kind, status }, body?.reason ?? null);
  return Response.json({ punch: r.rows[0] }, { status: 201 });
}
