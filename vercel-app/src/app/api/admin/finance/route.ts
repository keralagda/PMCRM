import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const [coa, cc, settings] = await Promise.all([
    q(ctx!.owner, "select * from chart_of_accounts where owner_id=$1 order by code", [ctx!.owner]),
    q(ctx!.owner, "select * from cost_centres where owner_id=$1 order by code", [ctx!.owner]),
    q(ctx!.owner, "select currency, vat_rate, vat_recoverable, chart_id, cost_centre_default, budget_period from tenant_settings where owner_id=$1", [ctx!.owner]),
  ]);
  return Response.json({ chartOfAccounts: coa.rows, costCentres: cc.rows, settings: settings.rows[0] ?? null });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "add_account") {
    if (!body.code || !body.name) return Response.json({ error: "Code and name required." }, { status: 400 });
    const r = await q(ctx!.owner, "insert into chart_of_accounts (owner_id, code, name, account_type) values ($1,$2,$3,$4) returning *", [ctx!.owner, body.code, body.name, body.accountType ?? "Asset"]);
    await auditTransition(ctx!.owner, "chart_of_accounts", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { code: body.code }, null);
    return Response.json({ account: r.rows[0] }, { status: 201 });
  }
  if (body?.op === "add_cost_centre") {
    if (!body.code || !body.name) return Response.json({ error: "Code and name required." }, { status: 400 });
    const r = await q(ctx!.owner, "insert into cost_centres (owner_id, code, name) values ($1,$2,$3) returning *", [ctx!.owner, body.code, body.name]);
    await auditTransition(ctx!.owner, "cost_centre", String((r.rows[0] as Record<string, unknown>).id), "created", ctx!.authUserId, null, { code: body.code }, null);
    return Response.json({ costCentre: r.rows[0] }, { status: 201 });
  }
  if (body?.op === "save_settings") {
    const vat = Number(body.vatRate);
    if (!Number.isFinite(vat) || vat < 0) return Response.json({ error: "VAT must be >= 0." }, { status: 400 });
    await q(ctx!.owner, "insert into tenant_settings (owner_id) values ($1) on conflict (owner_id) do nothing", [ctx!.owner]);
    const r = await q(ctx!.owner, `update tenant_settings set vat_rate=$1, vat_recoverable=$2, currency='AED', chart_id=coalesce($3, chart_id), cost_centre_default=coalesce($4, cost_centre_default), budget_period=coalesce($5, budget_period)
      where owner_id=$6 returning *`, [vat, !!body.vatRecoverable, body.chartId ?? null, body.costCentre ?? null, body.budgetPeriod ?? null, ctx!.owner]);
    await auditTransition(ctx!.owner, "settings", ctx!.owner, "finance_saved", ctx!.authUserId, null, { vatRate: vat }, null);
    return Response.json({ settings: r.rows[0] });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
