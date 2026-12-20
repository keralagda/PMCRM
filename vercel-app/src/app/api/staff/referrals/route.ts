import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  // Self only + progress percent only. No invoice amounts (V).
  const refs = await q(ctx!.owner, "select id, company_name, contact_person, contact_phone, contact_email, interest, notes, stage, threshold_progress_percent, created_at from referrals where owner_id=$1 and referring_staff_id=$2 order by created_at desc limit 50", [ctx!.owner, ctx!.staffId]);
  const rewards = await q(ctx!.owner, "select * from referral_rewards where owner_id=$1 and staff_id=$2 order by created_at desc limit 50", [ctx!.owner, ctx!.staffId]);
  return Response.json({ referrals: refs.rows, rewards: rewards.rows });
}

export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  if (!ctx!.staffId) return Response.json({ error: "No staff profile." }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!body?.companyName?.trim() || !body?.contactPerson?.trim()) return Response.json({ error: "Company and contact person required." }, { status: 400 });
  // referring_staff_id auto-bound from session; never from client (V)
  const r = await q(ctx!.owner, `insert into referrals (owner_id, referring_staff_id, company_name, contact_person, contact_phone, contact_email, interest, notes, stage, threshold_progress_percent)
    values ($1,$2,$3,$4,$5,$6,$7,$8,'Submitted',0) returning *`,
    [ctx!.owner, ctx!.staffId, body.companyName.trim(), body.contactPerson.trim(), body.contactPhone ?? null, body.contactEmail ?? null, body.interest ?? null, body.notes ?? null]);
  await auditTransition(ctx!.owner, "referral", String((r.rows[0] as Record<string, unknown>).id), "submitted", ctx!.authUserId, null, { staffId: ctx!.staffId }, null);
  return Response.json({ referral: r.rows[0] }, { status: 201 });
}
