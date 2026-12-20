import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
import { syncApprovalToPurchaseOrder } from "@/lib/accounting";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind");
  const status = searchParams.get("status");
  const clauses = ["owner_id=$1"]; const vals: unknown[] = [ctx!.owner];
  if (kind) { vals.push(kind); clauses.push(`kind=$${vals.length}`); }
  if (status) { vals.push(status); clauses.push(`status=$${vals.length}`); }
  const r = await q(ctx!.owner, `select * from approvals where ${clauses.join(" and ")} order by created_at desc limit 100`, vals);
  // Also pull pending expenses/overtime/referrals as unified rows (V: real data)
  const ex = await q(ctx!.owner, "select id, category as label, amount_fils, merchant, status from expenses where owner_id=$1 and status='Submitted' order by created_at desc limit 20", [ctx!.owner]);
  const ot = await q(ctx!.owner, "select id, date::text as label, justification, status from overtime_requests where owner_id=$1 and status='Submitted' order by created_at desc limit 20", [ctx!.owner]);
  const rf = await q(ctx!.owner, "select id, company_name as label, stage, stage as status from referrals where owner_id=$1 and stage in ('Submitted','Under Review') order by created_at desc limit 20", [ctx!.owner]);
  const qr = await q(ctx!.owner, "select r.id, r.company_name, r.threshold_progress_percent, sp.name as staff_name from referrals r join staff_profiles sp on sp.id=r.referring_staff_id where r.owner_id=$1 and r.stage='Threshold Qualified' order by r.created_at desc limit 20", [ctx!.owner]);
  const lv = await q(ctx!.owner, "select lr.id, sp.name as label, lr.from_date::text, lr.to_date::text, lr.reason, lr.status from leave_requests lr left join staff_profiles sp on sp.id=lr.staff_id where lr.owner_id=$1 and lr.status='Pending' order by lr.created_at desc limit 20", [ctx!.owner]);
  const ac = await q(ctx!.owner, "select ac.id, sp.name as staff_name, ac.reason, ac.status, ac.created_at, ap.kind as punch_kind, ap.at as punch_at from attendance_corrections ac join staff_profiles sp on sp.id=ac.staff_id left join attendance_punches ap on ap.id=ac.punch_id where ac.owner_id=$1 and ac.status='Pending' order by ac.created_at desc limit 20", [ctx!.owner]);
  const rw = await q(ctx!.owner, "select rr.id, sp.name as staff_name, r.company_name as referral_company, rr.amount_fils, rr.status, rr.settlement_ref, rr.decision_reason, rr.reversal_reason, rr.created_at from referral_rewards rr join staff_profiles sp on sp.id=rr.staff_id left join referrals r on r.id=rr.referral_id where rr.owner_id=$1 order by rr.created_at desc limit 50", [ctx!.owner]);
  return Response.json({ approvals: r.rows, pendingExpenses: ex.rows, pendingOvertime: ot.rows, pendingReferrals: rf.rows, pendingLeaves: lv.rows, rewards: rw.rows, qualifiedReferrals: qr.rows, pendingCorrections: ac.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  // Approve / reject / create PO approval
  if (body?.kind && body?.entityId && body?.action === "create") {
    const r = await q(ctx!.owner, `insert into approvals (owner_id, kind, entity_id, entity_ref, requested_by, requested_by_name, amount_fils, history)
      values ($1,$2,$3,$4,$5,$6,$7,jsonb_build_array(jsonb_build_object('action','created','by',$8::text))) returning *`,
      [ctx!.owner, body.kind, body.entityId, body.entityRef ?? null, ctx!.authUserId, ctx!.staffName, Number(body.amountFils ?? 0), ctx!.authUserId]);
    await auditTransition(ctx!.owner, "approval", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { kind: body.kind }, null);
    return Response.json({ approval: r.rows[0] }, { status: 201 });
  }
  if (body?.id && (body.action === "approve" || body.action === "reject")) {
    const before = await q(ctx!.owner, "select * from approvals where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
    if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
    const row = before.rows[0] as Record<string, unknown>;
    if (body.action === "reject" && !String(body.reason ?? "").trim()) return Response.json({ error: "Rejection reason is required." }, { status: 400 });
    // Anti-self-approval (V)
    if (body.action === "approve" && String(row.requested_by) === ctx!.authUserId && !body.override) {
      return Response.json({ error: "Creator cannot approve their own item. Explicit audited override required." }, { status: 403 });
    }
    const newStatus = body.action === "approve" ? "Approved" : "Rejected";
    const r = await q(ctx!.owner, `update approvals set status=$1, reason=$2, decided_by=$3, decided_at=now(),
      history = history || jsonb_build_array(jsonb_build_object('action',$6::text,'by',$7::text,'reason',coalesce($2,'')::text,'at',now()::text))
      where id=$4 and owner_id=$5 returning *`,
      [newStatus, body.reason ?? null, ctx!.authUserId, body.id, ctx!.owner, newStatus, ctx!.authUserId]);
    await auditTransition(ctx!.owner, "approval", body.id, newStatus.toLowerCase(), ctx!.authUserId, { status: row.status }, { status: newStatus }, body.reason ?? (body.override ? "override" : null));
    // Phase 2: approving or rejecting a Purchase Order / Subcontract approval updates the PO status.
    const po = await syncApprovalToPurchaseOrder(ctx!.owner, ctx!.authUserId, row, body.action === "approve" ? "approve" : "reject");
    if (po) {
      await auditTransition(ctx!.owner, "purchase_order", String(po.id), body.action === "approve" ? "approved" : "rejected", ctx!.authUserId, { status: "Submitted" }, { status: po.status }, body.reason ?? null);
    }
    return Response.json({ approval: r.rows[0], purchaseOrder: po });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
