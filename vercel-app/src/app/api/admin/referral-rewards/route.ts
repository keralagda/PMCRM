import { q, tx } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition, notifyStaff } from "@/lib/audit2";
export const dynamic = "force-dynamic";

const STATUSES = ["Pending", "Approved", "Paid", "Reversed"];

export async function GET(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const clauses = ["rr.owner_id=$1"]; const vals: unknown[] = [ctx!.owner];
  if (status && STATUSES.includes(status)) { vals.push(status); clauses.push(`rr.status=$${vals.length}`); }
  const r = await q(ctx!.owner, `select rr.*, sp.name as staff_name, sp.employee_no, r.company_name as referral_company
    from referral_rewards rr
    join staff_profiles sp on sp.id=rr.staff_id
    left join referrals r on r.id=rr.referral_id
    where ${clauses.join(" and ")} order by rr.created_at desc limit 100`, vals);
  return Response.json({ rewards: r.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext(); const denied = guardAdmin(ctx); if (denied) return denied;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? "");
  if (action === "create") {
    const referralId = String(body?.referralId ?? "").trim();
    const amountFils = Number(body?.amountFils);
    if (!referralId || !Number.isFinite(amountFils) || amountFils <= 0) return Response.json({ error: "referralId and positive amountFils required." }, { status: 400 });
    const ref = await q(ctx!.owner, "select r.id, r.referring_staff_id, r.stage from referrals r where r.id=$1 and r.owner_id=$2", [referralId, ctx!.owner]);
    if (!ref.rows[0]) return Response.json({ error: "Referral not found." }, { status: 404 });
    const r = ref.rows[0] as Record<string, unknown>;
    if (!['Threshold Qualified', 'Reward Approved', 'Paid'].includes(String(r.stage))) {
      return Response.json({ error: "Referral must be Threshold Qualified or later." }, { status: 409 });
    }
    const dup = await q(ctx!.owner, "select 1 from referral_rewards where owner_id=$1 and referral_id=$2 and status in ('Pending','Approved','Paid') limit 1", [ctx!.owner, referralId]);
    if (dup.rows[0]) return Response.json({ error: "An active reward already exists for this referral." }, { status: 409 });
    const ins = await q(ctx!.owner, `insert into referral_rewards (owner_id, staff_id, referral_id, amount_fils, status) values ($1,$2,$3,$4,'Pending') returning *`,
      [ctx!.owner, r.referring_staff_id, referralId, Math.round(amountFils)]);
    await auditTransition(ctx!.owner, "referral_reward", String((ins.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { referralId, amountFils }, null);
    return Response.json({ reward: ins.rows[0] }, { status: 201 });
  }
  if (!body?.id || !["approve", "settle", "reverse"].includes(action)) {
    return Response.json({ error: "Id and action (approve/settle/reverse) required." }, { status: 400 });
  }
  const reason = String(body.reason ?? "").trim();
  if (action === "reverse" && !reason) return Response.json({ error: "Reversal reason is required." }, { status: 400 });

  const before = await q(ctx!.owner, "select * from referral_rewards where id=$1 and owner_id=$2", [body.id, ctx!.owner]);
  if (!before.rows[0]) return Response.json({ error: "Not found." }, { status: 404 });
  const rw = before.rows[0] as Record<string, unknown>;
  const cur = String(rw.status);

  // Anti-self-approval: the staff member who owns the reward cannot approve their own reward without an audited override.
  if (action === "approve" && !body.override) {
    const self = await q(ctx!.owner, "select 1 from staff_profiles where id=$1 and owner_id=$2 and auth_user_id=$3 limit 1",
      [rw.staff_id, ctx!.owner, ctx!.authUserId]);
    if (self.rows[0]) {
      return Response.json({ error: "You cannot approve your own referral reward. Explicit audited override required." }, { status: 403 });
    }
  }

  // State machine checks.
  if (action === "approve" && cur !== "Pending") return Response.json({ error: `Cannot approve a ${cur} reward.` }, { status: 409 });
  if (action === "settle" && cur !== "Approved") return Response.json({ error: `Cannot settle a ${cur} reward.` }, { status: 409 });
  if (action === "reverse" && cur !== "Approved" && cur !== "Paid") return Response.json({ error: `Cannot reverse a ${cur} reward.` }, { status: 409 });

  const newStatus = action === "approve" ? "Approved" : action === "settle" ? "Paid" : "Reversed";
  const settlementRef = String(body.settlementRef ?? "").trim() || null;

  await tx(ctx!.owner, async (c) => {
    if (action === "approve") {
      await c.query(`update referral_rewards set status='Approved', decided_by=$1, decided_at=now(), decision_reason=$2 where id=$3 and owner_id=$4`,
        [ctx!.authUserId, reason || null, body.id, ctx!.owner]);
    } else if (action === "settle") {
      await c.query(`update referral_rewards set status='Paid', settled_by=$1, settled_at=now(), settlement_ref=$2 where id=$3 and owner_id=$4`,
        [ctx!.authUserId, settlementRef, body.id, ctx!.owner]);
    } else {
      await c.query(`update referral_rewards set status='Reversed', reversed_by=$1, reversed_at=now(), reversal_reason=$2 where id=$3 and owner_id=$4`,
        [ctx!.authUserId, reason, body.id, ctx!.owner]);
    }
    // Keep the linked referral stage in step with the reward status.
    if (rw.referral_id) {
      const stage = action === "settle" ? "Paid" : action === "approve" ? "Reward Approved" : "Threshold Qualified";
      await c.query("update referrals set stage=$1 where id=$2 and owner_id=$3", [stage, rw.referral_id, ctx!.owner]);
    }
  });

  await auditTransition(ctx!.owner, "referral_reward", String(body.id), action, ctx!.authUserId,
    { status: cur }, { status: newStatus, settlementRef: settlementRef ?? undefined },
    reason || (body.override ? "override" : null));

  const title = action === "approve" ? "Referral reward approved" : action === "settle" ? "Referral reward paid" : "Referral reward reversed";
  await notifyStaff(ctx!.owner, String(rw.staff_id), title,
    action === "reverse" ? `Reason: ${reason}` : action === "settle" && settlementRef ? `Reference: ${settlementRef}` : "",
    "/staff/referrals");

  return Response.json({ ok: true, status: newStatus });
}
