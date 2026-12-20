import { q, tx } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition } from "@/lib/audit2";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  // Part numbers + quantities only. Zero cost fields (V).
  const r = await q(ctx!.owner, "select id, sku, name, unit, stock, reorder_at from parts_catalog_public where owner_id=$1 order by name limit 200", [ctx!.owner]);
  return Response.json({ parts: r.rows });
}

// Record usage (Consumed / Returned) or request missing parts
export async function POST(req: Request) {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const body = await req.json().catch(() => null);
  if (!body?.workOrderId || !body?.sku?.trim() || !(Number(body?.qty) > 0)) return Response.json({ error: "Job, SKU and qty required." }, { status: 400 });
  if (body?.mode === "request") {
    const r = await q(ctx!.owner, `insert into parts_requests (owner_id, work_order_id, product_id, sku, qty, urgency, photo_file_id, status)
      values ($1,$2,nullif($3,'')::uuid,$4,$5,$6,nullif($7,'')::uuid,'Requested') returning *`,
      [ctx!.owner, body.workOrderId, body.productId ?? "", body.sku.trim(), Number(body.qty), body.urgency ?? "normal", body.photoFileId ?? ""]);
    await auditTransition(ctx!.owner, "parts_request", String((r.rows[0] as Record<string, unknown>).id), "requested", ctx!.authUserId, null, { sku: body.sku }, null);
    return Response.json({ request: r.rows[0] }, { status: 201 });
  }
  const kind = body?.kind === "Returned" ? "Returned" : "Consumed";
  const sku = body.sku.trim();
  const qty = Number(body.qty);
  // Phase 2: parts usage moves the shared stock ledger (Consumed = Issue, Returned = Return).
  const usage = await tx(ctx!.owner, async (c) => {
    const r = await c.query(`insert into parts_usage (owner_id, work_order_id, product_id, sku, qty, kind, staff_id)
      values ($1,$2,nullif($3,'')::uuid,$4,$5,$6,$7) returning *`,
      [ctx!.owner, body.workOrderId, body.productId ?? "", sku, qty, kind, ctx!.staffId]);
    const row = r.rows[0] as Record<string, unknown>;
    const p = await c.query("select id from products where owner_id=$1 and sku=$2 for update", [ctx!.owner, sku]);
    const prod = p.rows[0] as { id: string } | undefined;
    if (prod) {
      const delta = kind === "Returned" ? qty : -qty;
      await c.query(
        `insert into stock_ledger (owner_id, product_id, sku, qty_delta, kind, ref_type, ref_id, note, created_by)
         values ($1,$2,$3,$4,$5,'Job Parts',$6,$7,$8)`,
        [ctx!.owner, prod.id, sku, delta, kind === "Returned" ? "Return" : "Issue", String(row.id), body.workOrderId ? `Job parts ${kind}` : `Parts ${kind}`, ctx!.authUserId]
      );
      await c.query("update products set stock = stock + $3 where owner_id=$1 and id=$2", [ctx!.owner, prod.id, delta]);
    }
    return row;
  });
  await auditTransition(ctx!.owner, "parts_usage", String(usage.id), kind, ctx!.authUserId, null, { sku }, null);
  return Response.json({ usage }, { status: 201 });
}
