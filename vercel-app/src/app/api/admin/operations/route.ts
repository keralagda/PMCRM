import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";
export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [settings, kits, plans] = await Promise.all([
    q(ctx!.owner, "select * from tenant_settings where owner_id=$1", [ctx!.owner]),
    q(ctx!.owner, "select id, name, interval_hours, version from maintenance_kits where owner_id=$1 order by created_at desc", [ctx!.owner]),
    q(ctx!.owner, "select count(*)::int as n from service_plans where owner_id=$1", [ctx!.owner]),
  ]);
  return Response.json({
    policies: {
      poTypes: ["Purchase Order","Service Order","Subcontract Order","Blanket Order"],
      reminderDays: [30, 15, 7],
      warehouse: process.env.WAREHOUSE_DEFAULT ?? "Main Warehouse",
      subcontractors: process.env.APPROVED_SUBCONTRACTORS ? process.env.APPROVED_SUBCONTRACTORS.split(",") : [],
      supplierScorecards: "Not Configured",
    },
    kits: kits.rows, servicePlanCount: (plans.rows[0] as Record<string, unknown>).n, settings: settings.rows[0] ?? null,
  });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "save_policy") {
    await auditTransition(ctx!.owner, "operations_policy", "policy", "saved", ctx!.authUserId, null, { key: body.key, value: body.value }, null);
    return Response.json({ ok: true, note: "Policy recorded. Environment-backed defaults stay until provider config is set." });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
