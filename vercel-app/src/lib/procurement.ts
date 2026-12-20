import type { PoolClient } from "pg";
import { q, tx } from "@/lib/db";
import { ApiError, ACC, nextRef, postJournal, getVatSettings, vatOn } from "@/lib/accounting";
import { auditTransition } from "@/lib/audit2";

/**
 * Phase 2: Trading Inventory, 4-Type / 6-Stage Procurement, Supplier invoices.
 * All writes run inside a transaction (tx) and write audit rows.
 */

export const PO_TYPES = ["Inventory Purchase", "Job Material Purchase", "Subcontract Service PO", "Mixed PO"] as const;
export type PoType = (typeof PO_TYPES)[number];

export const STAGE_LABELS: Record<number, string> = {
  1: "Purchase Request",
  2: "Supplier & Quote",
  3: "PO Approval",
  4: "Receipt / Service Acceptance",
  5: "Supplier Invoice & 3-Way Match",
  6: "Job Cost & Profit Allocation",
};

type Row = Record<string, unknown>;
type Client = PoolClient;

function num(v: unknown): number {
  return Number(v ?? 0);
}
function wholeFils(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new ApiError(400, `${label} must be 0 or more.`);
  return Math.round(n);
}
function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
function pgErr(e: unknown): string {
  const c = (e as { code?: string })?.code ?? "";
  return c;
}

/* ------------------------------------------------------------------ */
/* Read model for the Inventory & Procurement console                   */
/* ------------------------------------------------------------------ */

export async function getProcurementData(owner: string) {
  const [suppliers, products, reservations, ledger, units, requests, reqItems, pos, poLines, receipts, invoices, jobs, vat, settings, scorecards, poMonthly, invMonthly, payMonthly] = await Promise.all([
    q(owner, "select * from suppliers where owner_id=$1 order by name", [owner]),
    q(owner, "select * from products where owner_id=$1 order by name", [owner]),
    q(owner, "select r.*, p.sku, p.name as product_name from stock_reservations r join products p on p.id=r.product_id where r.owner_id=$1 order by r.created_at desc limit 100", [owner]),
    q(owner, "select * from stock_ledger where owner_id=$1 order by at desc limit 100", [owner]),
    q(owner, "select * from trading_units where owner_id=$1 order by created_at desc", [owner]),
    q(owner, "select * from purchase_requests where owner_id=$1 order by created_at desc limit 100", [owner]),
    q(owner, "select * from purchase_request_items where owner_id=$1 order by description", [owner]),
    q(owner, `select p.*, s.name as supplier_name, w.ref as job_ref
              from purchase_orders p
              left join suppliers s on s.id=p.supplier_id and s.owner_id=p.owner_id
              left join work_orders w on w.id=p.job_id and w.owner_id=p.owner_id
              where p.owner_id=$1 order by p.created_at desc limit 100`, [owner]),
    q(owner, "select * from purchase_order_lines where owner_id=$1 order by created_at", [owner]),
    q(owner, "select * from goods_receipts where owner_id=$1 order by received_at desc limit 100", [owner]),
    q(owner, "select * from supplier_invoices where owner_id=$1 order by recorded_at desc", [owner]),
    q(owner, `select w.id, w.ref, w.title, w.visit_state, c.name as customer
              from work_orders w left join customers c on c.id=w.customer_id
              where w.owner_id=$1 order by w.created_at desc limit 100`, [owner]),
    getVatSettings(owner),
    q(owner, "select cost_centre_default from tenant_settings where owner_id=$1", [owner]),
    // Supplier scorecards: orders, delivery lead time, invoice match, payments (existing data only).
    q(owner, `select s.id, s.code, s.name, s.status,
        coalesce(po.po_count,0)::int as po_count, coalesce(po.approved_count,0)::int as approved_count,
        coalesce(po.fulfilled_count,0)::int as fulfilled_count, coalesce(po.ordered_fils,0)::bigint as ordered_fils,
        coalesce(lead.material_fulfilled,0)::int as material_fulfilled, coalesce(lead.ontime,0)::int as ontime_count,
        coalesce(lead.promised_fulfilled,0)::int as promised_fulfilled, coalesce(lead.promised_ontime,0)::int as promised_ontime,
        lead.avg_lead_days,
        coalesce(inv.invoice_count,0)::int as invoice_count, coalesce(inv.matched_count,0)::int as matched_count,
        coalesce(inv.discrepancy_count,0)::int as discrepancy_count,
        coalesce(pay.paid_fils,0)::bigint as paid_fils, coalesce(cred.credited_fils,0)::bigint as credited_fils, coalesce(mp.matched_payable_fils,0)::bigint as matched_payable_fils
      from suppliers s
      left join (select supplier_id, count(*)::int as po_count,
          count(*) filter (where status='Approved')::int as approved_count,
          count(*) filter (where fulfilment in ('Received','Completed','Service Accepted'))::int as fulfilled_count,
          coalesce(sum(total_fils) filter (where status='Approved'),0)::bigint as ordered_fils
        from purchase_orders where owner_id=$1 group by supplier_id) po on po.supplier_id=s.id
      left join (select supplier_id, count(*)::int as material_fulfilled,
          count(*) filter (where lead_days <= 7)::int as ontime,
          count(*) filter (where expected_delivery_date is not null)::int as promised_fulfilled,
          count(*) filter (where expected_delivery_date is not null and (first_receipt_dubai)::date <= expected_delivery_date)::int as promised_ontime,
          avg(lead_days)::numeric as avg_lead_days
        from (select p2.id, p2.supplier_id, p2.expected_delivery_date, min(gr.received_at) as first_receipt_dubai, extract(epoch from (min(gr.received_at) - p2.approved_at)) / 86400 as lead_days
          from purchase_orders p2 join goods_receipts gr on gr.po_id=p2.id and gr.owner_id=p2.owner_id
          where p2.owner_id=$1 and p2.approved_at is not null and p2.fulfilment in ('Received','Completed')
          group by p2.id, p2.supplier_id, p2.approved_at, p2.expected_delivery_date) lead group by supplier_id) lead on lead.supplier_id=s.id
      left join (select p.supplier_id, count(i.id)::int as invoice_count,
          count(*) filter (where i.status='Matched')::int as matched_count,
          count(*) filter (where i.status='Discrepancy')::int as discrepancy_count
        from supplier_invoices i join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
        where i.owner_id=$1 group by p.supplier_id) inv on inv.supplier_id=s.id
      left join (select p.supplier_id, coalesce(sum(pay.amount_fils),0)::bigint as paid_fils
        from supplier_invoice_payments pay join supplier_invoices i on i.id=pay.invoice_id and i.owner_id=pay.owner_id
        join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id where pay.owner_id=$1 group by p.supplier_id) pay on pay.supplier_id=s.id
      left join (select p.supplier_id, coalesce(sum(cred.amount_fils),0)::bigint as credited_fils
        from supplier_credit_notes cred join supplier_invoices i on i.id=cred.invoice_id and i.owner_id=cred.owner_id
        join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id where cred.owner_id=$1 group by p.supplier_id) cred on cred.supplier_id=s.id
      left join (select p.supplier_id, coalesce(sum(i.total_fils),0)::bigint as matched_payable_fils
        from supplier_invoices i join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
        where i.owner_id=$1 and i.status='Matched' group by p.supplier_id) mp on mp.supplier_id=s.id
      where s.owner_id=$1 order by s.name`, [owner]),
    q(owner, `select supplier_id, to_char(created_at at time zone 'Asia/Dubai','YYYY-MM') as month, count(*)::int as po_count
      from purchase_orders where owner_id=$1 and supplier_id is not null group by supplier_id, month order by month`, [owner]),
    q(owner, `select p.supplier_id, to_char(i.recorded_at at time zone 'Asia/Dubai','YYYY-MM') as month,
        count(*)::int as invoice_count, count(*) filter (where i.status='Matched')::int as matched_count
      from supplier_invoices i join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
      where i.owner_id=$1 and p.supplier_id is not null group by p.supplier_id, month order by month`, [owner]),
    q(owner, `select p.supplier_id, to_char(pay.payment_date,'YYYY-MM') as month, coalesce(sum(pay.amount_fils),0)::bigint as paid_fils
      from supplier_invoice_payments pay join supplier_invoices i on i.id=pay.invoice_id and i.owner_id=pay.owner_id
      join purchase_orders p on p.id=i.po_id and p.owner_id=i.owner_id
      where pay.owner_id=$1 and p.supplier_id is not null group by p.supplier_id, month order by month`, [owner]),
  ]);

  const reservedMap = new Map<string, number>();
  for (const r of reservations.rows as Row[]) {
    if (r.status === "Active") reservedMap.set(String(r.product_id), (reservedMap.get(String(r.product_id)) ?? 0) + num(r.qty));
  }
  const productViews: Row[] = (products.rows as Row[]).map((p) => {
    const onHand = num(p.stock);
    const reserved = reservedMap.get(String(p.id)) ?? 0;
    return { ...p, on_hand: onHand, reserved, available: onHand - reserved };
  });

  const reqItemsByReq = new Map<string, Row[]>();
  for (const it of reqItems.rows as Row[]) {
    const list = reqItemsByReq.get(String(it.request_id)) ?? [];
    list.push(it);
    reqItemsByReq.set(String(it.request_id), list);
  }
  const requestViews = (requests.rows as Row[]).map((r) => ({ ...r, items: reqItemsByReq.get(String(r.id)) ?? [] }));

  const linesByPo = new Map<string, Row[]>();
  for (const l of poLines.rows as Row[]) {
    const list = linesByPo.get(String(l.po_id)) ?? [];
    list.push(l);
    linesByPo.set(String(l.po_id), list);
  }
  const invoicesByPo = new Map<string, Row[]>();
  for (const inv of invoices.rows as Row[]) {
    const list = invoicesByPo.get(String(inv.po_id)) ?? [];
    list.push(inv);
    invoicesByPo.set(String(inv.po_id), list);
  }
  const poViews = (pos.rows as Row[]).map((p) => ({
    ...p,
    lines: linesByPo.get(String(p.id)) ?? [],
    invoices: invoicesByPo.get(String(p.id)) ?? [],
    stage_label: STAGE_LABELS[Number(p.stage)] ?? "",
  }));

  return {
    suppliers: suppliers.rows,
    products: productViews,
    reservations: reservations.rows,
    stockLedger: ledger.rows,
    tradingUnits: units.rows,
    purchaseRequests: requestViews,
    purchaseOrders: poViews,
    goodsReceipts: receipts.rows,
    jobs: jobs.rows,
    vatSettings: vat,
    defaultCostCentre: (settings.rows[0] as Row | undefined)?.cost_centre_default ?? null,
    supplierScorecards: (scorecards.rows as Row[]).map((r) => {
      const materialFulfilled = num(r.material_fulfilled);
      const promisedFulfilled = num(r.promised_fulfilled);
      const invoiceCount = num(r.invoice_count);
      const paid = num(r.paid_fils);
      const matchedPayable = num(r.matched_payable_fils);
      const promisedOntime = num(r.promised_ontime);
      return {
        ...r,
        ontime_pct: promisedFulfilled > 0
          ? Math.round((promisedOntime / promisedFulfilled) * 1000) / 10
          : materialFulfilled > 0 ? Math.round((num(r.ontime_count) / materialFulfilled) * 1000) / 10 : null,
        ontime_basis: promisedFulfilled > 0 ? "Promised date" : "7 days",
        late_count: promisedFulfilled > 0 ? promisedFulfilled - promisedOntime : null,
        avg_lead_days: r.avg_lead_days === null || r.avg_lead_days === undefined ? null : Math.round(Number(r.avg_lead_days) * 10) / 10,
        match_rate_pct: invoiceCount > 0 ? Math.round((num(r.matched_count) / invoiceCount) * 1000) / 10 : null,
        still_payable_fils: Math.max(matchedPayable - paid - num(r.credited_fils), 0),
      };
    }),
    supplierScorecardTrends: (() => {
      const byKey = new Map<string, Row>();
      const supName = new Map((suppliers.rows as Row[]).map((s) => [String(s.id), String(s.name)]));
      const put = (supplierId: unknown, month: unknown, patch: Row) => {
        const key = `${String(supplierId)}|${String(month)}`;
        const cur = byKey.get(key) ?? { supplier_id: String(supplierId), supplier_name: supName.get(String(supplierId)) ?? "-", month: String(month), po_count: 0, invoice_count: 0, matched_count: 0, paid_fils: 0 };
        Object.assign(cur, patch);
        byKey.set(key, cur);
      };
      for (const r of poMonthly.rows as Row[]) put(r.supplier_id, r.month, { po_count: num(r.po_count) });
      for (const r of invMonthly.rows as Row[]) put(r.supplier_id, r.month, { invoice_count: num(r.invoice_count), matched_count: num(r.matched_count) });
      for (const r of payMonthly.rows as Row[]) put(r.supplier_id, r.month, { paid_fils: num(r.paid_fils) });
      return [...byKey.values()].sort((a, b) => String(a.supplier_name).localeCompare(String(b.supplier_name)) || String(a.month).localeCompare(String(b.month)));
    })(),
    lowStockAlerts: productViews
      .filter((p) => num(p.available) <= num(p.reorder_at))
      .map((p) => ({ id: p.id, sku: p.sku, name: p.name, available: num(p.available), reorder_at: num(p.reorder_at), suggested_order_qty: Math.max(num(p.reorder_at) - num(p.available) + 1, 1) })),
  };
}

/* ------------------------------------------------------------------ */
/* Suppliers, products, stock, trading units                           */
/* ------------------------------------------------------------------ */

export async function createSupplier(owner: string, actor: string, body: Row) {
  const name = String(body.name ?? "").trim();
  if (!name) throw new ApiError(400, "Supplier name is required.");
  const status = ["Approved", "On Hold", "Blocked"].includes(String(body.status)) ? String(body.status) : "Approved";
  try {
    return await tx(owner, async (c) => {
      const code = String(body.code ?? "").trim() || `SUP-${String((await c.query("select count(*)::int as n from suppliers where owner_id=$1", [owner])).rows[0].n as number + 1).padStart(3, "0")}`;
      const terms = Number(body.paymentTermsDays ?? 30);
      const r = await c.query(
        `insert into suppliers (owner_id, code, name, contact_name, phone, email, trn, category, status, notes, payment_terms_days)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
        [owner, code, name, body.contactName ?? null, body.phone ?? null, body.email ?? null, body.trn ?? null, body.category ?? null, status, body.notes ?? null, Number.isFinite(terms) && terms >= 0 ? Math.round(terms) : 30]
      );
      return r.rows[0] as Row;
    }).then(async (row) => {
      await auditTransition(owner, "supplier", String(row.id), "created", actor, null, { name, code: row.code }, null);
      return row;
    });
  } catch (e) {
    if (pgErr(e) === "23505") throw new ApiError(409, "A supplier with this name or code already exists.");
    throw e;
  }
}

export async function createProduct(owner: string, actor: string, body: Row) {
  const sku = String(body.sku ?? "").trim();
  const name = String(body.name ?? "").trim();
  if (!sku || !name) throw new ApiError(400, "SKU and name are required.");
  const scope = body.catalogScope === "Trading" ? "Trading" : "Maintenance";
  const costFils = wholeFils(body.costFils ?? 0, "Cost");
  const reorderAt = Number(body.reorderAt ?? 0);
  try {
    const row = await tx(owner, async (c) => {
      const r = await c.query(
        `insert into products (owner_id, sku, name, unit, stock, reorder_at, cost_fils, catalog_scope)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
        [owner, sku, name, String(body.unit ?? "pc") || "pc", 0, Number.isFinite(reorderAt) && reorderAt >= 0 ? reorderAt : 0, costFils, scope]
      );
      return r.rows[0] as Row;
    });
    await auditTransition(owner, "product", String(row.id), "created", actor, null, { sku, scope }, null);
    return row;
  } catch (e) {
    if (pgErr(e) === "23505") throw new ApiError(409, "A product with this SKU already exists.");
    throw e;
  }
}

export async function adjustStock(owner: string, actor: string, body: Row) {
  const sku = String(body.sku ?? "").trim();
  const delta = Number(body.qtyDelta);
  if (!sku) throw new ApiError(400, "SKU is required.");
  if (!Number.isFinite(delta) || delta === 0) throw new ApiError(400, "Quantity change must be a non-zero number.");
  const out = await tx(owner, async (c) => {
    const p = await c.query("select * from products where owner_id=$1 and sku=$2 for update", [owner, sku]);
    const prod = p.rows[0] as Row | undefined;
    if (!prod) throw new ApiError(404, "Product not found.");
    const next = num(prod.stock) + delta;
    if (next < 0) throw new ApiError(409, `Stock cannot go negative. On hand is ${num(prod.stock)}.`);
    const led = await c.query(
      `insert into stock_ledger (owner_id, product_id, sku, qty_delta, kind, ref_type, note, created_by)
       values ($1,$2,$3,$4,'Adjustment','Manual',$5,$6) returning *`,
      [owner, prod.id, sku, delta, body.note ?? null, actor]
    );
    await c.query("update products set stock=$1 where owner_id=$2 and id=$3", [next, owner, prod.id]);
    return { ledger: led.rows[0] as Row, onHand: next };
  });
  await auditTransition(owner, "stock", sku, "adjusted", actor, null, { qtyDelta: delta }, typeof body.note === "string" ? body.note : null);
  return out;
}

export async function reserveStock(owner: string, actor: string, body: Row) {
  const sku = String(body.sku ?? "").trim();
  const qty = Number(body.qty);
  if (!sku) throw new ApiError(400, "SKU is required.");
  if (!Number.isFinite(qty) || qty <= 0) throw new ApiError(400, "Quantity must be more than 0.");
  const jobId = isUuid(body.jobId) ? body.jobId : null;
  const out = await tx(owner, async (c) => {
    const p = await c.query("select * from products where owner_id=$1 and sku=$2 for update", [owner, sku]);
    const prod = p.rows[0] as Row | undefined;
    if (!prod) throw new ApiError(404, "Product not found.");
    const res = await c.query(
      "select coalesce(sum(qty),0)::text as q from stock_reservations where owner_id=$1 and product_id=$2 and status='Active'",
      [owner, prod.id]
    );
    const reserved = num((res.rows[0] as Row).q);
    const available = num(prod.stock) - reserved;
    if (qty > available) throw new ApiError(409, `Not enough available stock. Available: ${available}, requested: ${qty}.`);
    const r = await c.query(
      `insert into stock_reservations (owner_id, product_id, job_id, qty, status, note, created_by)
       values ($1,$2,$3,$4,'Active',$5,$6) returning *`,
      [owner, prod.id, jobId, qty, body.note ?? null, actor]
    );
    return { reservation: r.rows[0] as Row, available: available - qty };
  });
  await auditTransition(owner, "stock_reservation", String(out.reservation.id), "reserved", actor, null, { sku, qty }, null);
  return out;
}

export async function releaseReservation(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "Reservation id is required.");
  const r = await tx(owner, async (c) => {
    const u = await c.query(
      "update stock_reservations set status='Released', released_at=now() where owner_id=$1 and id=$2 and status='Active' returning *",
      [owner, body.id]
    );
    if (!u.rows[0]) throw new ApiError(409, "Reservation is not active.");
    return u.rows[0] as Row;
  });
  await auditTransition(owner, "stock_reservation", String(body.id), "released", actor, null, null, null);
  return r;
}

export async function addTradingUnit(owner: string, actor: string, body: Row) {
  const name = String(body.name ?? "").trim();
  const serial = String(body.serial ?? "").trim();
  if (!name || !serial) throw new ApiError(400, "Name and serial number are required.");
  try {
    const row = await tx(owner, async (c) => {
      const r = await c.query(
        `insert into trading_units (owner_id, name, make, model, serial, year, cost_fils, sale_price_fils, status, notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'In Stock',$9) returning *`,
        [owner, name, body.make ?? null, body.model ?? null, serial, Number.isFinite(Number(body.year)) && Number(body.year) > 0 ? Number(body.year) : null, wholeFils(body.costFils ?? 0, "Cost"), wholeFils(body.salePriceFils ?? 0, "Sale price"), body.notes ?? null]
      );
      return r.rows[0] as Row;
    });
    await auditTransition(owner, "trading_unit", String(row.id), "created", actor, null, { serial }, null);
    return row;
  } catch (e) {
    if (pgErr(e) === "23505") throw new ApiError(409, "A trading unit with this serial number already exists.");
    throw e;
  }
}

/** Anti-double-sale: only an In Stock unit can be marked Sold, inside a locked transaction. */
export async function sellTradingUnit(owner: string, actor: string, body: Row) {
  if (!isUuid(body.unitId)) throw new ApiError(400, "Trading unit is required.");
  const price = body.priceFils === undefined || body.priceFils === "" ? null : wholeFils(body.priceFils, "Sale price");
  const out = await tx(owner, async (c) => {
    const before = await c.query("select * from trading_units where owner_id=$1 and id=$2 for update", [owner, body.unitId]);
    const unit = before.rows[0] as Row | undefined;
    if (!unit) throw new ApiError(404, "Trading unit not found.");
    if (unit.status !== "In Stock") throw new ApiError(409, `Unit is not available. Status is ${String(unit.status)}.`);
    const u = await c.query(
      `update trading_units set status='Sold', sold_at=now(), sale_ref=$3, sale_price_fils=coalesce($4, sale_price_fils)
       where owner_id=$1 and id=$2 and status='In Stock' returning *`,
      [owner, body.unitId, body.saleRef ?? null, price]
    );
    if (!u.rows[0]) throw new ApiError(409, "Unit is not available.");
    return u.rows[0] as Row;
  });
  await auditTransition(owner, "trading_unit", String(body.unitId), "sold", actor, { status: "In Stock" }, { status: "Sold", saleRef: body.saleRef ?? null }, null);
  return out;
}

/* ------------------------------------------------------------------ */
/* Stage 1: Purchase Requests                                          */
/* ------------------------------------------------------------------ */

export async function createPurchaseRequest(owner: string, actor: string, body: Row) {
  const rawItems = Array.isArray(body.items) ? (body.items as Row[]) : [];
  const items = rawItems
    .map((it) => ({ sku: String(it.sku ?? "").trim() || null, description: String(it.description ?? "").trim(), qty: Number(it.qty) }))
    .filter((it) => (it.sku || it.description) && Number.isFinite(it.qty) && it.qty > 0);
  if (items.length === 0) throw new ApiError(400, "Add at least one item with a part or description and a quantity.");
  const urgency = ["low", "normal", "high", "emergency"].includes(String(body.urgency)) ? String(body.urgency) : "normal";
  const row = await tx(owner, async (c) => {
    const ref = await nextRef(c, owner, "purchase_requests");
    const r = await c.query(
      `insert into purchase_requests (owner_id, ref, requested_by, requested_by_name, job_id, justification, urgency, status)
       values ($1,$2,$3,$4,$5,$6,$7,'Submitted') returning *`,
      [owner, ref, actor, body.requestedByName ?? null, isUuid(body.jobId) ? body.jobId : null, body.justification ?? null, urgency]
    );
    const pr = r.rows[0] as Row;
    for (const it of items) {
      await c.query("insert into purchase_request_items (owner_id, request_id, sku, description, qty) values ($1,$2,$3,$4,$5)", [owner, pr.id, it.sku, it.description, it.qty]);
    }
    return pr;
  });
  await auditTransition(owner, "purchase_request", String(row.id), "submitted", actor, null, { ref: row.ref }, null);
  return row;
}

export async function decidePurchaseRequest(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "Purchase request id is required.");
  const action = body.action === "approve" ? "approve" : body.action === "reject" ? "reject" : null;
  if (!action) throw new ApiError(400, "Action must be approve or reject.");
  const reason = String(body.reason ?? "").trim();
  if (action === "reject" && !reason) throw new ApiError(400, "Rejection reason is required.");
  const out = await tx(owner, async (c) => {
    const before = await c.query("select * from purchase_requests where owner_id=$1 and id=$2 for update", [owner, body.id]);
    const pr = before.rows[0] as Row | undefined;
    if (!pr) throw new ApiError(404, "Purchase request not found.");
    if (pr.status !== "Submitted") throw new ApiError(409, `Request is already ${String(pr.status)}.`);
    if (action === "approve" && pr.requested_by === actor && !body.override) {
      throw new ApiError(403, "Creator cannot approve their own request. Explicit audited override required.");
    }
    const u = await c.query(
      "update purchase_requests set status=$3, reason=$4, decided_by=$5, decided_at=now() where owner_id=$1 and id=$2 returning *",
      [owner, body.id, action === "approve" ? "Approved" : "Rejected", reason || null, actor]
    );
    return u.rows[0] as Row;
  });
  await auditTransition(owner, "purchase_request", String(body.id), action === "approve" ? "approved" : "rejected", actor, { status: "Submitted" }, { status: action === "approve" ? "Approved" : "Rejected" }, reason || (body.override ? "override" : null));
  return out;
}

/* ------------------------------------------------------------------ */
/* Stage 2-3: Purchase Orders (4 types)                                */
/* ------------------------------------------------------------------ */

type LineInput = { lineType: "Material" | "Service"; sku: string | null; description: string; qty: number; unitPriceFils: number };

function normaliseLines(rawLines: unknown): LineInput[] {
  const arr = Array.isArray(rawLines) ? (rawLines as Row[]) : [];
  return arr.map((l) => {
    const lineType = l.lineType === "Service" ? "Service" : "Material";
    const qty = Number(l.qty);
    const unitPriceFils = wholeFils(l.unitPriceFils ?? 0, "Unit price");
    return {
      lineType,
      sku: lineType === "Material" ? String(l.sku ?? "").trim() : null,
      description: String(l.description ?? "").trim(),
      qty: Number.isFinite(qty) && qty > 0 ? qty : 0,
      unitPriceFils,
    };
  });
}

async function createPOInTx(c: Client, owner: string, actor: string, body: Row): Promise<Row> {
  const poType = String(body.poType ?? "");
  if (!(PO_TYPES as readonly string[]).includes(poType)) throw new ApiError(400, "PO type must be one of the 4 types.");
  if (!isUuid(body.supplierId)) throw new ApiError(400, "Select a supplier.");
  const sup = await c.query("select * from suppliers where owner_id=$1 and id=$2", [owner, body.supplierId]);
  const supplier = sup.rows[0] as Row | undefined;
  if (!supplier) throw new ApiError(404, "Supplier not found.");
  if (supplier.status === "Blocked") throw new ApiError(409, "Supplier is blocked.");

  const lines = normaliseLines(body.lines);
  if (lines.length === 0) throw new ApiError(400, "Add at least one PO line.");
  for (const l of lines) {
    if (l.qty <= 0) throw new ApiError(400, "Every line needs a quantity more than 0.");
    if (l.lineType === "Service" && !l.description) throw new ApiError(400, "Service lines need a description.");
    if (l.lineType === "Material" && !l.sku) throw new ApiError(400, "Material lines need a part (SKU).");
  }
  const material = lines.filter((l) => l.lineType === "Material");
  const service = lines.filter((l) => l.lineType === "Service");
  const jobId = isUuid(body.jobId) ? body.jobId : null;

  if (poType === "Inventory Purchase" && (material.length !== lines.length || lines.length === 0)) {
    throw new ApiError(400, "Inventory Purchase accepts Material lines only.");
  }
  if (poType === "Job Material Purchase") {
    if (material.length !== lines.length) throw new ApiError(400, "Job Material Purchase accepts Material lines only.");
    if (!jobId) throw new ApiError(400, "Job Material Purchase needs a job.");
  }
  if (poType === "Subcontract Service PO") {
    if (service.length !== lines.length || service.length === 0) throw new ApiError(400, "Subcontract Service PO accepts Service lines only. It never adds stock.");
    if (!jobId) throw new ApiError(400, "Subcontract Service PO needs a job for cost allocation.");
  }
  if (poType === "Mixed PO" && !(material.length > 0 && service.length > 0)) {
    throw new ApiError(400, "Mixed PO needs at least one Material line and one Service line.");
  }

  // Material lines must point to a real product of this owner.
  for (const m of material) {
    const p = await c.query("select id, sku from products where owner_id=$1 and sku=$2", [owner, m.sku]);
    if (!p.rows[0]) throw new ApiError(400, `Part not found in catalog: ${m.sku}.`);
  }
  if (jobId) {
    const j = await c.query("select id from work_orders where owner_id=$1 and id=$2", [owner, jobId]);
    if (!j.rows[0]) throw new ApiError(404, "Job not found.");
  }

  const subtotal = lines.reduce((s, l) => s + Math.round(l.qty * l.unitPriceFils), 0);
  const rateRaw = body.vatRate === undefined || body.vatRate === "" || body.vatRate === null ? null : Number(body.vatRate);
  let vatRate: number;
  if (rateRaw !== null) {
    if (!Number.isFinite(rateRaw) || rateRaw < 0) throw new ApiError(400, "VAT rate must be 0 or more.");
    vatRate = rateRaw;
  } else {
    vatRate = (await getVatSettings(owner)).vat_rate;
  }
  const vat = vatOn(subtotal, vatRate);
  const total = subtotal + vat;

  const expectedDeliveryDate = typeof body.expectedDeliveryDate === "string" && body.expectedDeliveryDate ? body.expectedDeliveryDate : null;
  if (expectedDeliveryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expectedDeliveryDate)) throw new ApiError(400, "Expected delivery date must be YYYY-MM-DD.");
  const ref = await nextRef(c, owner, "purchase_orders");
  const r = await c.query(
    `insert into purchase_orders (owner_id, ref, supplier, supplier_id, po_type, job_id, machine_id, request_id,
       cost_centre, subtotal_fils, vat_rate, vat_fils, total_fils, status, stage, requested_by, notes, expected_delivery_date)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'Draft',2,$14,$15,$16) returning *`,
    [owner, ref, String(supplier.name), body.supplierId, poType, jobId, isUuid(body.machineId) ? body.machineId : null,
      isUuid(body.requestId) ? body.requestId : null, body.costCentre ?? null, subtotal, vatRate, vat, total, actor, body.notes ?? null, expectedDeliveryDate]
  );
  const po = r.rows[0] as Row;
  for (const l of lines) {
    await c.query(
      `insert into purchase_order_lines (owner_id, po_id, line_type, sku, description, qty, unit_price_fils)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [owner, po.id, l.lineType, l.sku, l.description || l.sku || "", l.qty, l.unitPriceFils]
    );
  }
  if (isUuid(body.requestId)) {
    await c.query("update purchase_requests set status='Converted', converted_po_id=$3 where owner_id=$1 and id=$2", [owner, body.requestId, po.id]);
  }
  return po;
}

export async function createPurchaseOrder(owner: string, actor: string, body: Row) {
  const po = await tx(owner, (c) => createPOInTx(c, owner, actor, body));
  await auditTransition(owner, "purchase_order", String(po.id), "created", actor, null, { ref: po.ref, poType: po.po_type, totalFils: po.total_fils }, null);
  return po;
}

/** Convert an approved Purchase Request into a Draft PO (stage 2). */
export async function convertPurchaseRequest(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "Purchase request id is required.");
  const po = await tx(owner, async (c) => {
    const pr = await c.query("select * from purchase_requests where owner_id=$1 and id=$2 for update", [owner, body.id]);
    const row = pr.rows[0] as Row | undefined;
    if (!row) throw new ApiError(404, "Purchase request not found.");
    if (row.status !== "Approved") throw new ApiError(409, `Only an approved request can become a PO. Status is ${String(row.status)}.`);
    const items = await c.query("select i.*, p.name as product_name from purchase_request_items i left join products p on p.sku=i.sku and p.owner_id=i.owner_id where i.owner_id=$1 and i.request_id=$2 order by i.description", [owner, body.id]);
    const lines = (items.rows as Row[]).map((it) => ({
      lineType: "Material" as const,
      sku: it.sku ? String(it.sku) : "",
      description: String(it.product_name ?? it.description ?? ""),
      qty: num(it.qty),
      unitPriceFils: 0,
    }));
    if (lines.some((l) => !l.sku)) throw new ApiError(400, "Every request item needs a catalog SKU before it can become a PO.");
    const po = await createPOInTx(c, owner, actor, {
      poType: row.job_id ? "Job Material Purchase" : "Inventory Purchase",
      supplierId: body.supplierId,
      jobId: row.job_id ?? undefined,
      requestId: row.id,
      costCentre: body.costCentre ?? undefined,
      lines: body.lines ?? lines,
    });
    return po;
  });
  await auditTransition(owner, "purchase_request", String(body.id), "converted", actor, { status: "Approved" }, { status: "Converted", poId: po.id }, null);
  return po;
}

export async function submitPurchaseOrder(owner: string, actor: string, body: Row) {
  if (!isUuid(body.id)) throw new ApiError(400, "PO id is required.");
  const po = await tx(owner, async (c) => {
    const r = await c.query("select * from purchase_orders where owner_id=$1 and id=$2 for update", [owner, body.id]);
    const row = r.rows[0] as Row | undefined;
    if (!row) throw new ApiError(404, "Purchase order not found.");
    if (row.status !== "Draft") throw new ApiError(409, `Only a Draft PO can be submitted. Status is ${String(row.status)}.`);
    const lines = await c.query("select id from purchase_order_lines where owner_id=$1 and po_id=$2", [owner, body.id]);
    if (lines.rows.length === 0) throw new ApiError(400, "PO has no lines.");
    if (num(row.total_fils) <= 0) throw new ApiError(400, "PO total must be more than zero. Add unit prices.");
    const u = await c.query("update purchase_orders set status='Submitted', stage=greatest(stage,3) where owner_id=$1 and id=$2 returning *", [owner, body.id]);
    const kind = row.po_type === "Subcontract Service PO" ? "Subcontract Engagements" : "Purchase Orders";
    const pending = await c.query("select id from approvals where owner_id=$1 and entity_id=$2 and status='Pending'", [owner, String(body.id)]);
    if (pending.rows.length === 0) {
      await c.query(
        `insert into approvals (owner_id, kind, entity_id, entity_ref, requested_by, requested_by_name, amount_fils, history)
         values ($1,$2,$3,$4,$5,$6,$7,jsonb_build_array(jsonb_build_object('action','created','by',$8::text)))`,
        [owner, kind, String(body.id), String(row.ref), actor, body.requestedByName ?? null, num(row.total_fils), actor]
      );
    }
    return u.rows[0] as Row;
  });
  await auditTransition(owner, "purchase_order", String(body.id), "submitted", actor, { status: "Draft" }, { status: "Submitted" }, null);
  return po;
}

/* ------------------------------------------------------------------ */
/* Stage 4: Goods receipt / Service acceptance                         */
/* ------------------------------------------------------------------ */

async function refreshFulfilment(c: Client, owner: string, poId: string): Promise<Row> {
  const poR = await c.query("select * from purchase_orders where owner_id=$1 and id=$2", [owner, poId]);
  const po = poR.rows[0] as Row;
  const linesR = await c.query("select * from purchase_order_lines where owner_id=$1 and po_id=$2", [owner, poId]);
  const lines = linesR.rows as Row[];
  const mat = lines.filter((l) => l.line_type === "Material");
  const svc = lines.filter((l) => l.line_type === "Service");
  const matDone = mat.every((l) => num(l.received_qty) >= num(l.qty));
  const anyMat = mat.some((l) => num(l.received_qty) > 0);
  const svcDone = svc.every((l) => l.service_done === true);
  let fulfilment: string;
  if (mat.length > 0 && svc.length > 0) {
    if (matDone && svcDone) fulfilment = "Completed";
    else if (matDone) fulfilment = "Received";
    else if (anyMat) fulfilment = "Part Received";
    else if (svcDone) fulfilment = "Service Accepted";
    else fulfilment = "Open";
  } else if (svc.length > 0) {
    fulfilment = svcDone ? "Completed" : "Open";
  } else {
    fulfilment = matDone ? "Received" : anyMat ? "Part Received" : "Open";
  }
  const u = await c.query("update purchase_orders set fulfilment=$3, stage=greatest(stage,4) where owner_id=$1 and id=$2 returning *", [owner, poId, fulfilment]);
  return u.rows[0] as Row;
}

export async function receiveGoods(owner: string, actor: string, body: Row) {
  if (!isUuid(body.poId)) throw new ApiError(400, "PO is required.");
  const poId: string = body.poId as string;
  const raw = Array.isArray(body.lines) ? (body.lines as Row[]) : [];
  const receipts = raw
    .map((l) => ({ lineId: String(l.lineId ?? ""), qty: Number(l.qty) }))
    .filter((l) => isUuid(l.lineId) && Number.isFinite(l.qty) && l.qty > 0);
  if (receipts.length === 0) throw new ApiError(400, "Enter a quantity to receive on at least one material line.");

  const out = await tx(owner, async (c) => {
    const poR = await c.query("select * from purchase_orders where owner_id=$1 and id=$2 for update", [owner, poId]);
    const po = poR.rows[0] as Row | undefined;
    if (!po) throw new ApiError(404, "Purchase order not found.");
    if (po.status !== "Approved") throw new ApiError(409, "PO must be approved before goods receipt.");
    if (po.po_type === "Subcontract Service PO") throw new ApiError(400, "Subcontract Service PO has no physical stock. Record internal service acceptance instead.");

    const linesR = await c.query("select * from purchase_order_lines where owner_id=$1 and po_id=$2", [owner, poId]);
    const lineMap = new Map((linesR.rows as Row[]).map((l) => [String(l.id), l]));
    for (const r of receipts) {
      const line = lineMap.get(r.lineId);
      if (!line) throw new ApiError(404, "PO line not found.");
      if (line.line_type !== "Material") throw new ApiError(400, "Only material lines can be received into stock.");
      const remaining = num(line.qty) - num(line.received_qty);
      if (r.qty > remaining) throw new ApiError(409, `Received quantity is more than the open quantity (${remaining}) on ${String(line.description)}.`);
    }

    const ref = await nextRef(c, owner, "goods_receipts");
    const gr = await c.query(
      "insert into goods_receipts (owner_id, po_id, ref, note, received_by) values ($1,$2,$3,$4,$5) returning *",
      [owner, poId, ref, typeof body.note === "string" ? body.note : null, actor]
    );
    const receipt = gr.rows[0] as Row;
    for (const r of receipts) {
      const line = lineMap.get(r.lineId)!;
      await c.query("update purchase_order_lines set received_qty = received_qty + $4 where owner_id=$1 and po_id=$2 and id=$3", [owner, poId, r.lineId, r.qty]);
      const p = await c.query("select id from products where owner_id=$1 and sku=$2", [owner, line.sku]);
      const prod = p.rows[0] as Row | undefined;
      if (!prod) throw new ApiError(409, `Part ${String(line.sku)} is missing from the catalog.`);
      await c.query(
        `insert into stock_ledger (owner_id, product_id, sku, qty_delta, kind, ref_type, ref_id, note, created_by)
         values ($1,$2,$3,$4,'Receipt','Goods Receipt',$5,$6,$7)`,
        [owner, prod.id, line.sku, r.qty, receipt.id, `${String(po.ref)} receipt ${ref}`, actor]
      );
      await c.query("update products set stock = stock + $3 where owner_id=$1 and id=$2", [owner, prod.id, r.qty]);
    }
    const updated = await refreshFulfilment(c, owner, poId);
    return { receipt, po: updated };
  });
  await auditTransition(owner, "purchase_order", poId, "goods_received", actor, null, { receipt: out.receipt.ref, fulfilment: out.po.fulfilment }, null);
  return out;
}

export async function acceptService(owner: string, actor: string, body: Row) {
  if (!isUuid(body.poId)) throw new ApiError(400, "PO is required.");
  const poId: string = body.poId as string;
  const note = typeof body.note === "string" ? body.note : null;
  const out = await tx(owner, async (c) => {
    const poR = await c.query("select * from purchase_orders where owner_id=$1 and id=$2 for update", [owner, poId]);
    const po = poR.rows[0] as Row | undefined;
    if (!po) throw new ApiError(404, "Purchase order not found.");
    if (po.status !== "Approved") throw new ApiError(409, "PO must be approved before service acceptance.");
    const svc = await c.query("select id from purchase_order_lines where owner_id=$1 and po_id=$2 and line_type='Service'", [owner, poId]);
    if (svc.rows.length === 0) throw new ApiError(400, "This PO has no service lines.");
    await c.query("update purchase_order_lines set service_done=true where owner_id=$1 and po_id=$2 and line_type='Service'", [owner, poId]);
    const updated = await refreshFulfilment(c, owner, poId);
    return updated;
  });
  await auditTransition(owner, "purchase_order", poId, "service_accepted", actor, null, { fulfilment: out.fulfilment }, note);
  return out;
}

/* ------------------------------------------------------------------ */
/* Stage 5-6: Supplier invoice, 3-way match, journal and job cost      */
/* ------------------------------------------------------------------ */

export async function recordSupplierInvoice(owner: string, actor: string, body: Row) {
  if (!isUuid(body.poId)) throw new ApiError(400, "PO is required.");
  const invoiceNo = String(body.invoiceNo ?? "").trim();
  if (!invoiceNo) throw new ApiError(400, "Supplier invoice number is required.");
  const subtotalFils = wholeFils(body.subtotalFils, "Invoice subtotal");
  const vatFils = wholeFils(body.vatFils ?? 0, "Invoice VAT");
  const totalFils = wholeFils(body.totalFils ?? subtotalFils + vatFils, "Invoice total");
  if (totalFils <= 0) throw new ApiError(400, "Invoice total must be more than zero.");
  if (totalFils !== subtotalFils + vatFils) throw new ApiError(400, "Invoice total must equal subtotal plus VAT.");

  const out = await tx(owner, async (c) => {
    const poR = await c.query("select * from purchase_orders where owner_id=$1 and id=$2 for update", [owner, body.poId]);
    const po = poR.rows[0] as Row | undefined;
    if (!po) throw new ApiError(404, "Purchase order not found.");
    if (po.status !== "Approved") throw new ApiError(409, "PO must be approved before invoice matching.");

    const linesR = await c.query("select * from purchase_order_lines where owner_id=$1 and po_id=$2", [owner, body.poId]);
    const lines = linesR.rows as Row[];
    const svcLines = lines.filter((l) => l.line_type === "Service");
    if (svcLines.length > 0 && svcLines.some((l) => l.service_done !== true)) {
      throw new ApiError(409, "Service acceptance is required before invoice matching on this PO.");
    }

    // 3-way match: PO ordered value vs received/accepted value vs supplier invoice.
    let matchedSubtotal = 0;
    for (const l of lines) {
      if (l.line_type === "Material") matchedSubtotal += Math.round(num(l.received_qty) * num(l.unit_price_fils));
      else matchedSubtotal += Math.round(num(l.qty) * num(l.unit_price_fils));
    }
    const orderedValue = num(po.subtotal_fils);
    const matched = matchedSubtotal === subtotalFils && matchedSubtotal === orderedValue;
    const note = matched
      ? `3-way match OK: PO ${orderedValue}, received/accepted ${matchedSubtotal}, invoice ${subtotalFils}`
      : `3-way mismatch: PO ${orderedValue}, received/accepted ${matchedSubtotal}, invoice ${subtotalFils}`;

    const existing = await c.query(
      "select * from supplier_invoices where owner_id=$1 and po_id=$2 and supplier_invoice_no=$3",
      [owner, body.poId, invoiceNo]
    );
    if (existing.rows[0] && (existing.rows[0] as Row).status === "Matched") {
      throw new ApiError(409, "This supplier invoice is already matched and posted.");
    }
    const status = matched ? "Matched" : "Discrepancy";
    const dueRaw = typeof body.dueDate === "string" && body.dueDate ? body.dueDate : null;
    if (dueRaw && !/^\d{4}-\d{2}-\d{2}$/.test(dueRaw)) throw new ApiError(400, "Due date must be YYYY-MM-DD.");
    const termsR = await c.query("select coalesce(s.payment_terms_days,30) as terms from purchase_orders p left join suppliers s on s.id=p.supplier_id and s.owner_id=p.owner_id where p.owner_id=$1 and p.id=$2", [owner, body.poId]);
    const termsDays = num((termsR.rows[0] as Row | undefined)?.terms ?? 30);
    const invR = existing.rows[0]
      ? await c.query(
          `update supplier_invoices set subtotal_fils=$4, vat_fils=$5, total_fils=$6, status=$7, match_note=$8, recorded_by=$9, recorded_at=now(),
             due_date=coalesce(nullif($10,'')::date, (current_date + ($11::int || ' days')::interval)::date)
           where owner_id=$1 and po_id=$2 and supplier_invoice_no=$3 returning *`,
          [owner, body.poId, invoiceNo, subtotalFils, vatFils, totalFils, status, note, actor, dueRaw ?? "", termsDays]
        )
      : await c.query(
          `insert into supplier_invoices (owner_id, po_id, supplier_invoice_no, subtotal_fils, vat_fils, total_fils, status, match_note, recorded_by, due_date)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9, coalesce(nullif($10,'')::date, (current_date + ($11::int || ' days')::interval)::date)) returning *`,
          [owner, body.poId, invoiceNo, subtotalFils, vatFils, totalFils, status, note, actor, dueRaw ?? "", termsDays]
        );
    const invoice = invR.rows[0] as Row;

    if (!matched) {
      await c.query("update purchase_orders set invoice_status='Discrepancy', stage=greatest(stage,5) where owner_id=$1 and id=$2", [owner, body.poId]);
      return { invoice, status, expectedSubtotalFils: matchedSubtotal, orderedSubtotalFils: orderedValue, journal: null };
    }

    // Post double-entry journal for the matched invoice.
    const vatSettings = await c.query("select vat_rate, vat_recoverable from tenant_settings where owner_id=$1", [owner]);
    const vatRecoverable = !!(vatSettings.rows[0] as Row | undefined)?.vat_recoverable;
    const jobId = (po.job_id as string | null) ?? null;
    const costCentre = (po.cost_centre as string | null) ?? null;
    const poType = String(po.po_type);

    let matSub = 0;
    let svcSub = 0;
    for (const l of lines) {
      const amt = Math.round((l.line_type === "Material" ? num(l.received_qty) : num(l.qty)) * num(l.unit_price_fils));
      if (l.line_type === "Material") matSub += amt;
      else svcSub += amt;
    }
    const buckets: { accountCode: string; amount: number; jobId: string | null }[] = [];
    const matToStock = poType === "Inventory Purchase" || (poType === "Mixed PO" && !jobId);
    const matJobSub = matToStock ? 0 : matSub;
    if (matSub > 0) {
      buckets.push({ accountCode: matToStock ? ACC.inventory : ACC.jobCost, amount: matSub, jobId: matToStock ? null : jobId });
    }
    if (svcSub > 0) buckets.push({ accountCode: ACC.subcontract, amount: svcSub, jobId });
    // Recognized job cost net of recoverable VAT: job material + service on this job.
    const jobNet = jobId ? matJobSub + svcSub : 0;

    const vatRecover = vatRecoverable && vatFils > 0;
    const jLines: { accountCode: string; debitFils?: number; creditFils?: number; costCentre?: string | null; jobId?: string | null }[] = [];
    if (vatRecover) {
      for (const b of buckets) if (b.amount > 0) jLines.push({ accountCode: b.accountCode, debitFils: b.amount, jobId: b.jobId, costCentre: b.jobId ? costCentre : null });
      jLines.push({ accountCode: ACC.vatInput, debitFils: vatFils, jobId: null, costCentre: null });
    } else {
      // Non-recoverable VAT is added to cost, split across buckets by value.
      let remainingVat = vatFils;
      buckets.forEach((b, i) => {
        const share = i === buckets.length - 1 ? remainingVat : Math.round((vatFils * b.amount) / Math.max(subtotalFils, 1));
        b.amount += share;
        remainingVat -= share;
      });
      for (const b of buckets) if (b.amount > 0) jLines.push({ accountCode: b.accountCode, debitFils: b.amount, jobId: b.jobId, costCentre: b.jobId ? costCentre : null });
    }
    jLines.push({ accountCode: ACC.ap, creditFils: totalFils, jobId: null, costCentre: null });

    const journal = await postJournal(c, owner, {
      memo: `Supplier invoice ${invoiceNo} · ${String(po.ref)} · ${String(po.supplier)}`,
      sourceType: "Supplier Invoice",
      sourceId: String(invoice.id),
      jobId,
      costCentre,
      createdBy: actor,
      lines: jLines,
    });

    // Stage 6: recognized job cost (net of recoverable VAT). One row per invoice.
    if (jobId && jobNet > 0) {
      await c.query(
        `insert into job_costs (owner_id, job_id, source_type, source_id, description, amount_fils, created_by)
         values ($1,$2,'Supplier Invoice',$3,$4,$5,$6)
         on conflict (owner_id, source_type, source_id) do nothing`,
        [owner, jobId, String(invoice.id), `Supplier invoice ${invoiceNo} (${String(po.ref)})`, jobNet, actor]
      );
    }

    const invU = await c.query(
      "update supplier_invoices set status='Matched', matched_by=$3, matched_at=now() where owner_id=$1 and id=$2 returning *",
      [owner, invoice.id, actor]
    );
    await c.query(
      "update purchase_orders set invoice_status='Matched', stage=6 where owner_id=$1 and id=$2",
      [owner, body.poId]
    );
    return { invoice: invU.rows[0] as Row, status: "Matched", expectedSubtotalFils: matchedSubtotal, orderedSubtotalFils: orderedValue, journal };
  });
  await auditTransition(
    owner,
    "supplier_invoice",
    String(out.invoice.id),
    out.status === "Matched" ? "matched" : "recorded_with_discrepancy",
    actor,
    null,
    { poId: body.poId, invoiceNo, status: out.status, journal: out.journal ? out.journal.ref : null },
    null
  );
  return out;
}
