import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [services, rewards] = await Promise.all([
    q(ctx!.owner, "select * from ai_services where owner_id=$1 limit 1", [ctx!.owner]),
    q(ctx!.owner, "select count(*)::int as n, coalesce(sum(amount_fils),0)::text as total from referral_rewards where owner_id=$1", [ctx!.owner]),
  ]);
  return Response.json({
    policies: {
      shiftTemplates: ["Day", "Night", "Split"],
      breakRule: "Unpaid breaks subtract from net attendance. Gross attendance = first check-in to check-out.",
      overtimeRule: "Overlapping submitted shifts are rejected. Daily threshold configurable at deploy.",
      selfieConsent: "Selfie is optional. Exception check-in with reason routes to supervisor review.",
      selfieRetentionDays: Number(process.env.SELFIE_RETENTION_DAYS ?? 90),
      referralPolicies: ["Single invoice threshold", "Cumulative paid-invoice threshold"],
      rewardFormula: "Percent of paid invoice value. Staff sees stage and progress percent only.",
      reversalRule: "Cancelled or refunded invoices reverse the reward ledger entry.",
    },
    rewardTotals: rewards.rows[0],
  });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "save_policy") {
    await auditTransition(ctx!.owner, "workforce_policy", body.key ?? "policy", "saved", ctx!.authUserId, null, { key: body.key, value: body.value }, null);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
