import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const { searchParams } = new URL(req.url);
  const report = searchParams.get("type") ?? "summary";

  if (report === "crm_pipeline") {
    const r = await q(o, `select stage, count(*)::int as deals, coalesce(sum(value_fils),0)::bigint as total_fils from crm_opportunities where owner_id=$1 group by stage order by deals desc`, [o]);
    return Response.json({ type: report, rows: r.rows });
  }
  if (report === "service_sla") {
    const r = await q(o, `select visit_state, priority, count(*)::int as jobs from work_orders where owner_id=$1 group by visit_state, priority order by jobs desc`, [o]);
    return Response.json({ type: report, rows: r.rows });
  }
  if (report === "ar_ageing") {
    const r = await q(o, `select status, count(*)::int as invoices, coalesce(sum(total_fils - paid_fils),0)::bigint as outstanding_fils from customer_invoices where owner_id=$1 and status != 'Void' group by status`, [o]);
    return Response.json({ type: report, rows: r.rows });
  }
  if (report === "inventory_health") {
    const r = await q(o, `select sku, name, stock, reorder_at, case when stock <= reorder_at then 'Low Stock' else 'OK' end as health from products where owner_id=$1 order by (stock - reorder_at) asc limit 50`, [o]);
    return Response.json({ type: report, rows: r.rows });
  }

  // Default executive BI summary
  const [cust, leads, opps, inv, jobs, machines, po, qms, rentals] = await Promise.all([
    q<{ n: number }>(o, "select count(*)::int as n from customers where owner_id=$1", [o]),
    q<{ n: number }>(o, "select count(*)::int as n from crm_leads where owner_id=$1", [o]),
    q<{ n: number; v: string }>(o, "select count(*)::int as n, coalesce(sum(value_fils),0)::text as v from crm_opportunities where owner_id=$1 and stage not in ('Won','Lost')", [o]),
    q<{ b: string; p: string }>(o, "select coalesce(sum(total_fils),0)::text as b, coalesce(sum(paid_fils),0)::text as p from customer_invoices where owner_id=$1 and status != 'Void'", [o]),
    q<{ n: number }>(o, "select count(*)::int as n from work_orders where owner_id=$1", [o]),
    q<{ n: number }>(o, "select count(*)::int as n from machines where owner_id=$1", [o]),
    q<{ v: string }>(o, "select coalesce(sum(total_fils),0)::text as v from purchase_orders where owner_id=$1", [o]),
    q<{ n: number }>(o, "select count(*)::int as n from qms_records where owner_id=$1 and status != 'Closed'", [o]),
    q<{ n: number }>(o, "select count(*)::int as n from rental_agreements where owner_id=$1 and status='Active'", [o]),
  ]);

  return Response.json({
    type: "summary",
    metrics: {
      customers: cust.rows[0]?.n ?? 0,
      leads: leads.rows[0]?.n ?? 0,
      openOpportunities: opps.rows[0]?.n ?? 0,
      pipelineValueFils: Number(opps.rows[0]?.v ?? 0),
      invoicedFils: Number(inv.rows[0]?.b ?? 0),
      collectedFils: Number(inv.rows[0]?.p ?? 0),
      workOrders: jobs.rows[0]?.n ?? 0,
      machines: machines.rows[0]?.n ?? 0,
      poCommitmentsFils: Number(po.rows[0]?.v ?? 0),
      openQms: qms.rows[0]?.n ?? 0,
      activeRentals: rentals.rows[0]?.n ?? 0,
    },
  });
}
