"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { moneyAed, timeDubai, dubaiDay } from "@/lib/format";

type Row = Record<string, any>;
type PoLineDraft = { lineType: "Material" | "Service"; sku: string; description: string; qty: string; price: string };

const PO_TYPES = ["Inventory Purchase", "Job Material Purchase", "Subcontract Service PO", "Mixed PO"] as const;
const STAGES = ["Purchase Request", "Supplier & Quote", "PO Approval", "Receipt / Service Acceptance", "Supplier Invoice & 3-Way Match", "Job Cost & Profit Allocation"];
const TABS = ["Stock", "Trading", "Suppliers", "Requests", "Purchase Orders"] as const;

const aed = (fils: unknown) => moneyAed(Number(fils ?? 0));
const toFils = (value: string) => Math.round(Number(value || 0) * 100);
const num = (value: unknown) => Number(value ?? 0);

function pill(status: string): string {
  const v = String(status ?? "").toLowerCase();
  if (["active", "approved", "matched", "sold", "completed", "received", "ok", "in stock", "converted"].includes(v)) return "green";
  if (["rejected", "blocked", "discrepancy", "low stock", "on hold", "emergency"].includes(v)) return "red";
  if (["draft", "submitted", "pending", "recorded", "part received", "service accepted", "open", "high", "reserved"].includes(v)) return "amber";
  if (["in progress"].includes(v)) return "blue";
  return "gray";
}

function emptyLine(type: "Material" | "Service" = "Material"): PoLineDraft {
  return { lineType: type, sku: "", description: "", qty: "1", price: "" };
}

export default function ProcurementConsole() {
  const [d, setD] = useState<Row | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Stock");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // forms
  const [sup, setSup] = useState({ name: "", contactName: "", phone: "", email: "", trn: "", category: "", terms: "30" });
  const [prd, setPrd] = useState({ sku: "", name: "", unit: "pc", scope: "Maintenance", cost: "", reorder: "" });
  const [adj, setAdj] = useState({ sku: "", qtyDelta: "", note: "" });
  const [rsv, setRsv] = useState({ sku: "", qty: "", jobId: "", note: "" });
  const [unit, setUnit] = useState({ name: "", make: "", model: "", serial: "", year: "", cost: "", price: "" });
  const [sell, setSell] = useState({ unitId: "", price: "", saleRef: "" });
  const [pr, setPr] = useState({ jobId: "", urgency: "normal", justification: "", sku: "", qty: "1", description: "" });
  const [prReasons, setPrReasons] = useState<Record<string, string>>({});
  const [convertFor, setConvertFor] = useState<string | null>(null);
  const [convertSup, setConvertSup] = useState("");
  const [convertPrices, setConvertPrices] = useState<Record<string, string>>({});
  const [poForm, setPoForm] = useState<{ poType: string; supplierId: string; jobId: string; costCentre: string; notes: string; vatRate: string; expectedDeliveryDate: string; lines: PoLineDraft[] }>({
    poType: "Inventory Purchase", supplierId: "", jobId: "", costCentre: "", notes: "", vatRate: "", expectedDeliveryDate: "", lines: [emptyLine("Material")],
  });
  const [recvQty, setRecvQty] = useState<Record<string, string>>({});
  const [invForms, setInvForms] = useState<Record<string, { invoiceNo: string; subtotal: string; vat: string; dueDate: string }>>({});

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/procurement");
      const b = await r.json();
      if (!r.ok) return setLoadErr(b.error ?? "Load failed.");
      setD(b);
      setLoadErr("");
    } catch {
      setLoadErr("Could not reach the server.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(op: string, body: Row, okMsg: string, after?: (b: Row) => string | void) {
    setBusy(true); setErr(""); setMsg("");
    try {
      const r = await fetch("/api/admin/procurement", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, ...body }) });
      const b = await r.json();
      if (!r.ok) { setErr(b.error ?? "Failed."); return null; }
      const custom = after ? after(b) : undefined;
      setMsg(custom || okMsg);
      await load();
      return b as Row;
    } catch {
      setErr("Could not reach the server.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  if (loadErr) return <p className="msg-err" role="alert">{loadErr}</p>;
  if (!d) return <p className="module-sub">Loading procurement…</p>;

  const products: Row[] = d.products;
  const jobs: Row[] = d.jobs;
  const suppliers: Row[] = d.suppliers;
  const pos: Row[] = d.purchaseOrders;
  const lowStock = products.filter((p) => num(p.on_hand) <= num(p.reorder_at));
  const stockValue = products.reduce((s, p) => s + num(p.on_hand) * num(p.cost_fils), 0);
  const openPos = pos.filter((p) => ["Draft", "Submitted", "Approved"].includes(String(p.status)) && p.stage < 6);
  const pendingPrs = (d.purchaseRequests as Row[]).filter((p) => p.status === "Submitted");
  const unitsInStock = (d.tradingUnits as Row[]).filter((u) => u.status === "In Stock");
  const defaultVat = d.vatSettings?.vat_rate ?? 0;

  function changePoType(t: string) {
    const lines = t === "Subcontract Service PO" ? [emptyLine("Service")] : t === "Mixed PO" ? [emptyLine("Material"), emptyLine("Service")] : [emptyLine("Material")];
    setPoForm((f) => ({ ...f, poType: t, lines }));
  }

  async function submitPo() {
    const body = {
      poType: poForm.poType, supplierId: poForm.supplierId, jobId: poForm.jobId || undefined, costCentre: poForm.costCentre || undefined,
      notes: poForm.notes || undefined, vatRate: poForm.vatRate === "" ? undefined : Number(poForm.vatRate), expectedDeliveryDate: poForm.expectedDeliveryDate || undefined,
      lines: poForm.lines.map((l) => ({ lineType: l.lineType, sku: l.sku || undefined, description: l.description, qty: Number(l.qty), unitPriceFils: toFils(l.price) })),
    };
    const b = await post("create_po", body, "Draft PO created.");
    if (b) setPoForm((f) => ({ ...f, notes: "", lines: f.poType === "Subcontract Service PO" ? [emptyLine("Service")] : f.poType === "Mixed PO" ? [emptyLine("Material"), emptyLine("Service")] : [emptyLine("Material")] }));
  }

  async function submitInvoice(po: Row) {
    const f = invForms[po.id] ?? { invoiceNo: "", subtotal: "", vat: "", dueDate: "" };
    const subtotal = toFils(f.subtotal);
    const vat = toFils(f.vat);
    const b = await post("record_invoice", { poId: po.id, invoiceNo: f.invoiceNo, subtotalFils: subtotal, vatFils: vat, totalFils: subtotal + vat, dueDate: f.dueDate || undefined }, "Invoice saved.", (res) =>
      res.status === "Matched"
        ? `Invoice matched. Journal ${res.journal?.ref ?? ""} posted. PO stage 6: job cost allocated.`
        : `Discrepancy: invoice subtotal ${aed(subtotal)} does not match received value ${aed(res.expectedSubtotalFils)} (ordered ${aed(res.orderedSubtotalFils)}). No journal posted.`
    );
    if (b && b.status === "Matched") setInvForms((m) => ({ ...m, [po.id]: { invoiceNo: "", subtotal: "", vat: "", dueDate: "" } }));
  }

  return (
    <section className="console">
      <header className="module-head">
        <h1>Inventory &amp; Procurement</h1>
        <p className="module-sub">Shared stock ledger, trading inventory, and 4-type / 6-stage procurement. Live data.</p>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Products</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{products.length}</strong></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Low Stock</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{lowStock.length}</strong></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Stock Value</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(stockValue)}</strong></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Open POs</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{openPos.length}</strong></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Requests Waiting</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{pendingPrs.length}</strong></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Trading Units In Stock</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{unitsInStock.length}</strong></div>
      </div>

      <div className="console-tabs" role="tablist" aria-label="Procurement sections">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className="console-tab" onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {err && <p className="msg-err" role="alert">{err}</p>}
      {msg && <p className="msg-ok" role="status">{msg}</p>}

      {/* ------------------------------- STOCK ------------------------------- */}
      {tab === "Stock" && (
        <>
          {(d.lowStockAlerts as Row[]).length > 0 && (
            <div className="console-card" style={{ borderColor: "#7a2e2e" }}>
              <h2>Low Stock Alerts ({(d.lowStockAlerts as Row[]).length})</h2>
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>SKU</th><th>Product</th><th className="col-num">Available</th><th className="col-num">Reorder At</th><th className="col-num">Suggested Order Qty</th></tr></thead>
                  <tbody>
                    {(d.lowStockAlerts as Row[]).map((a) => (
                      <tr key={String(a.id)}>
                        <td className="mono-cell">{String(a.sku)}</td><td>{String(a.name)}</td>
                        <td className="col-num">{num(a.available)}</td><td className="col-num">{num(a.reorder_at)}</td>
                        <td className="col-num">{num(a.suggested_order_qty)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="console-card">
            <h2>Products &amp; Available Stock</h2>
            <p className="module-sub">Available = On Hand − Active Reservations.</p>
            {products.length === 0 ? <p className="empty-state">No products yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>SKU</th><th>Product</th><th>Scope</th><th>Unit</th><th className="col-num">On Hand</th><th className="col-num">Reserved</th><th className="col-num">Available</th><th className="col-num">Reorder At</th><th className="col-num">Cost</th><th>Status</th></tr></thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={String(p.id)}>
                        <td className="mono-cell">{String(p.sku)}</td>
                        <td>{String(p.name)}</td>
                        <td><span className={`pill pill-${p.catalog_scope === "Trading" ? "blue" : "gray"}`}>{String(p.catalog_scope)}</span></td>
                        <td>{String(p.unit)}</td>
                        <td className="col-num">{num(p.on_hand)}</td>
                        <td className="col-num">{num(p.reserved)}</td>
                        <td className="col-num">{num(p.available)}</td>
                        <td className="col-num">{num(p.reorder_at)}</td>
                        <td className="col-num">{aed(p.cost_fils)}</td>
                        <td><span className={`pill pill-${num(p.on_hand) <= num(p.reorder_at) ? "red" : "green"}`}>{num(p.on_hand) <= num(p.reorder_at) ? "Low stock" : "OK"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="console-card">
            <h2>Add Product</h2>
            <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("create_product", { sku: prd.sku, name: prd.name, unit: prd.unit, catalogScope: prd.scope, costFils: toFils(prd.cost), reorderAt: Number(prd.reorder || 0) }, "Product added.").then((b) => { if (b) setPrd({ sku: "", name: "", unit: "pc", scope: prd.scope, cost: "", reorder: "" }); }); }}>
              <label className="field">SKU<input value={prd.sku} onChange={(e) => setPrd({ ...prd, sku: e.target.value })} placeholder="FLT-002" required /></label>
              <label className="field">Name<input value={prd.name} onChange={(e) => setPrd({ ...prd, name: e.target.value })} placeholder="Fuel filter" required /></label>
              <label className="field">Scope<select value={prd.scope} onChange={(e) => setPrd({ ...prd, scope: e.target.value })}><option>Maintenance</option><option>Trading</option></select></label>
              <label className="field">Unit<input value={prd.unit} onChange={(e) => setPrd({ ...prd, unit: e.target.value })} /></label>
              <label className="field">Cost (AED)<input value={prd.cost} onChange={(e) => setPrd({ ...prd, cost: e.target.value })} inputMode="decimal" placeholder="0.00" /></label>
              <label className="field">Reorder at<input value={prd.reorder} onChange={(e) => setPrd({ ...prd, reorder: e.target.value })} inputMode="decimal" placeholder="0" /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Add Product</button></div>
            </form>
          </div>

          <div className="console-card">
            <h2>Stock Adjustment &amp; Reservation</h2>
            <div className="console-grid">
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("adjust_stock", { sku: adj.sku, qtyDelta: Number(adj.qtyDelta), note: adj.note || undefined }, "Stock adjusted.").then((b) => { if (b) setAdj({ sku: adj.sku, qtyDelta: "", note: "" }); }); }}>
                <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>Adjust stock (positive or negative)</h3>
                <label className="field">Product<select value={adj.sku} onChange={(e) => setAdj({ ...adj, sku: e.target.value })} required><option value="">Select…</option>{products.map((p) => <option key={String(p.id)} value={String(p.sku)}>{String(p.sku)} · {String(p.name)}</option>)}</select></label>
                <label className="field">Quantity change<input value={adj.qtyDelta} onChange={(e) => setAdj({ ...adj, qtyDelta: e.target.value })} inputMode="decimal" placeholder="+5 or -2" required /></label>
                <label className="field">Note<input value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} placeholder="Opening count" /></label>
                <div className="btn-row"><button type="submit" className="btn" disabled={busy}>Adjust Stock</button></div>
              </form>
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("reserve_stock", { sku: rsv.sku, qty: Number(rsv.qty), jobId: rsv.jobId || undefined, note: rsv.note || undefined }, "Stock reserved.").then((b) => { if (b) setRsv({ sku: rsv.sku, qty: "", jobId: "", note: "" }); }); }}>
                <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>Reserve stock for a job</h3>
                <label className="field">Product<select value={rsv.sku} onChange={(e) => setRsv({ ...rsv, sku: e.target.value })} required><option value="">Select…</option>{products.map((p) => <option key={String(p.id)} value={String(p.sku)}>{String(p.sku)} · available {num(p.available)}</option>)}</select></label>
                <label className="field">Quantity<input value={rsv.qty} onChange={(e) => setRsv({ ...rsv, qty: e.target.value })} inputMode="decimal" required /></label>
                <label className="field">Job (optional)<select value={rsv.jobId} onChange={(e) => setRsv({ ...rsv, jobId: e.target.value })}><option value="">—</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}</select></label>
                <div className="btn-row"><button type="submit" className="btn" disabled={busy}>Reserve Stock</button></div>
              </form>
            </div>
          </div>

          <div className="console-card">
            <h2>Reservations</h2>
            {(d.reservations as Row[]).length === 0 ? <p className="empty-state">No reservations yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>SKU</th><th>Product</th><th className="col-num">Qty</th><th>Status</th><th>Note</th><th>Created</th><th>Action</th></tr></thead>
                  <tbody>
                    {(d.reservations as Row[]).map((r) => (
                      <tr key={String(r.id)}>
                        <td className="mono-cell">{String(r.sku)}</td><td>{String(r.product_name)}</td><td className="col-num">{num(r.qty)}</td>
                        <td><span className={`pill pill-${pill(String(r.status))}`}>{String(r.status)}</span></td>
                        <td className="col-wrap">{String(r.note ?? "—")}</td><td className="col-time">{timeDubai(r.created_at)}</td>
                        <td>{r.status === "Active" && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("release_reservation", { id: r.id }, "Reservation released.")}>Release</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="console-card">
            <h2>Stock Ledger (latest 25)</h2>
            {(d.stockLedger as Row[]).length === 0 ? <p className="empty-state">No stock movements yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Time</th><th>SKU</th><th>Kind</th><th className="col-num">Change</th><th>Source</th><th>Note</th></tr></thead>
                  <tbody>
                    {(d.stockLedger as Row[]).slice(0, 25).map((l) => (
                      <tr key={String(l.id)}>
                        <td className="col-time">{timeDubai(l.at)}</td>
                        <td className="mono-cell">{String(l.sku)}</td>
                        <td><span className={`pill pill-${["Receipt", "Return"].includes(String(l.kind)) ? "green" : String(l.kind) === "Issue" ? "blue" : "amber"}`}>{String(l.kind)}</span></td>
                        <td className="col-num">{num(l.qty_delta) > 0 ? "+" : ""}{num(l.qty_delta)}</td>
                        <td>{String(l.ref_type ?? "—")}</td>
                        <td className="col-wrap">{String(l.note ?? "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ------------------------------- TRADING ------------------------------- */}
      {tab === "Trading" && (
        <>
          <div className="console-card">
            <h2>Trading Inventory (quantity items)</h2>
            {products.filter((p) => p.catalog_scope === "Trading").length === 0 ? <p className="empty-state">No trading products yet. Add one in the Stock tab with scope Trading.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>SKU</th><th>Product</th><th>Unit</th><th className="col-num">On Hand</th><th className="col-num">Available</th><th className="col-num">Cost</th></tr></thead>
                  <tbody>
                    {products.filter((p) => p.catalog_scope === "Trading").map((p) => (
                      <tr key={String(p.id)}><td className="mono-cell">{String(p.sku)}</td><td>{String(p.name)}</td><td>{String(p.unit)}</td><td className="col-num">{num(p.on_hand)}</td><td className="col-num">{num(p.available)}</td><td className="col-num">{aed(p.cost_fils)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="console-card">
            <h2>Serialized Trading Machines</h2>
            {(d.tradingUnits as Row[]).length === 0 ? <p className="empty-state">No trading machines yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Machine</th><th>Serial</th><th>Make / Model</th><th className="col-num">Cost</th><th className="col-num">Sale Price</th><th>Status</th><th>Sale Ref</th></tr></thead>
                  <tbody>
                    {(d.tradingUnits as Row[]).map((u) => (
                      <tr key={String(u.id)}>
                        <td>{String(u.name)}</td><td className="mono-cell">{String(u.serial)}</td><td>{[u.make, u.model].filter(Boolean).join(" ") || "—"}</td>
                        <td className="col-num">{aed(u.cost_fils)}</td><td className="col-num">{aed(u.sale_price_fils)}</td>
                        <td><span className={`pill pill-${pill(String(u.status))}`}>{String(u.status)}</span></td>
                        <td className="mono-cell">{String(u.sale_ref ?? "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="kit-note">A serial number is unique. Only an In Stock unit can be sold. A second sale is blocked.</p>
          </div>

          <div className="console-card">
            <h2>Add &amp; Sell Trading Machines</h2>
            <div className="console-grid">
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("add_trading_unit", { name: unit.name, make: unit.make || undefined, model: unit.model || undefined, serial: unit.serial, year: unit.year || undefined, costFils: toFils(unit.cost), salePriceFils: toFils(unit.price) }, "Trading unit added.").then((b) => { if (b) setUnit({ name: "", make: "", model: "", serial: "", year: "", cost: "", price: "" }); }); }}>
                <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>Add unit</h3>
                <label className="field">Machine name<input value={unit.name} onChange={(e) => setUnit({ ...unit, name: e.target.value })} placeholder="CAT 320 Excavator" required /></label>
                <label className="field">Serial<input value={unit.serial} onChange={(e) => setUnit({ ...unit, serial: e.target.value })} required /></label>
                <label className="field">Make<input value={unit.make} onChange={(e) => setUnit({ ...unit, make: e.target.value })} /></label>
                <label className="field">Model<input value={unit.model} onChange={(e) => setUnit({ ...unit, model: e.target.value })} /></label>
                <label className="field">Year<input value={unit.year} onChange={(e) => setUnit({ ...unit, year: e.target.value })} inputMode="numeric" /></label>
                <label className="field">Cost (AED)<input value={unit.cost} onChange={(e) => setUnit({ ...unit, cost: e.target.value })} inputMode="decimal" /></label>
                <label className="field">Sale price (AED)<input value={unit.price} onChange={(e) => setUnit({ ...unit, price: e.target.value })} inputMode="decimal" /></label>
                <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Add Unit</button></div>
              </form>
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("sell_trading_unit", { unitId: sell.unitId, saleRef: sell.saleRef || undefined, priceFils: sell.price ? toFils(sell.price) : undefined }, "Unit sold.").then((b) => { if (b) setSell({ unitId: "", price: "", saleRef: "" }); }); }}>
                <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>Sell unit</h3>
                <label className="field">Unit in stock<select value={sell.unitId} onChange={(e) => setSell({ ...sell, unitId: e.target.value })} required><option value="">Select…</option>{unitsInStock.map((u) => <option key={String(u.id)} value={String(u.id)}>{String(u.name)} · {String(u.serial)}</option>)}</select></label>
                <label className="field">Sale price (AED)<input value={sell.price} onChange={(e) => setSell({ ...sell, price: e.target.value })} inputMode="decimal" /></label>
                <label className="field">Sale reference<input value={sell.saleRef} onChange={(e) => setSell({ ...sell, saleRef: e.target.value })} placeholder="INV-9001" /></label>
                <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy || !sell.unitId}>Mark Sold</button></div>
              </form>
            </div>
          </div>
        </>
      )}

      {/* ------------------------------- SUPPLIERS ------------------------------- */}
      {tab === "Suppliers" && (
        <>
          <div className="console-card">
            <h2>Suppliers</h2>
            {suppliers.length === 0 ? <p className="empty-state">No suppliers yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Code</th><th>Supplier</th><th>Contact</th><th>Phone</th><th>Email</th><th>TRN</th><th>Category</th><th>Terms (days)</th><th>Status</th><th>Statement</th></tr></thead>
                  <tbody>
                    {suppliers.map((s) => (
                      <tr key={String(s.id)}>
                        <td className="mono-cell">{String(s.code)}</td><td>{String(s.name)}</td><td>{String(s.contact_name ?? "—")}</td><td>{String(s.phone ?? "—")}</td>
                        <td>{String(s.email ?? "—")}</td><td className="mono-cell">{String(s.trn ?? "—")}</td><td>{String(s.category ?? "—")}</td>
                        <td>{num(s.payment_terms_days ?? 30)}</td>
                        <td><span className={`pill pill-${pill(String(s.status))}`}>{String(s.status)}</span></td>
                        <td><a className="btn btn-sm" href={`/api/admin/accounting/suppliers/${String(s.id)}/statement/pdf`} download>PDF</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="console-card">
            <h2>Supplier Scorecards</h2>
            <p className="module-sub">From purchase orders, goods receipts, invoices and payments already tracked. On-time uses the promised delivery date when the PO has one. Otherwise it uses 7 days from PO approval as a fixed yardstick. Lead time covers material orders only.</p>
            {(d.supplierScorecards as Row[]).length === 0 ? <p className="empty-state">No suppliers yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Supplier</th><th className="col-num">Orders</th><th className="col-num">Approved</th><th className="col-num">Fulfilled</th><th className="col-num">Avg Lead (days)</th><th className="col-num">On-time %</th><th className="col-num">Invoices</th><th className="col-num">Match Rate %</th><th className="col-num">Total Paid</th><th className="col-num">Still Payable</th></tr></thead>
                  <tbody>
                    {(d.supplierScorecards as Row[]).map((sc) => (
                      <tr key={String(sc.id)}>
                        <td>{String(sc.name)} <span className="mono-cell" style={{ fontSize: 11 }}>{String(sc.code)}</span></td>
                        <td className="col-num">{num(sc.po_count)}</td>
                        <td className="col-num">{num(sc.approved_count)}</td>
                        <td className="col-num">{num(sc.fulfilled_count)}</td>
                        <td className="col-num">{sc.avg_lead_days === null || sc.avg_lead_days === undefined ? "—" : String(sc.avg_lead_days)}</td>
                        <td className="col-num">{sc.ontime_pct === null || sc.ontime_pct === undefined ? "—" : `${sc.ontime_pct}% (${String(sc.ontime_basis ?? "7 days")}${sc.late_count !== null && sc.late_count !== undefined ? `, ${sc.late_count} late` : ""})`}</td>
                        <td className="col-num">{num(sc.invoice_count)}</td>
                        <td className="col-num">{sc.match_rate_pct === null || sc.match_rate_pct === undefined ? "—" : `${sc.match_rate_pct}%`}</td>
                        <td className="col-num">{aed(sc.paid_fils)}</td>
                        <td className="col-num">{aed(sc.still_payable_fils)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="console-card">
            <h2>Scorecard Trends by Month</h2>
            <p className="module-sub">Orders are counted by PO month. Invoices by recorded month. Paid amounts by payment month.</p>
            {(d.supplierScorecardTrends as Row[]).length === 0 ? <p className="empty-state">No trend data yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Supplier</th><th>Month</th><th className="col-num">Orders</th><th className="col-num">Invoices</th><th className="col-num">Matched</th><th className="col-num">Paid</th></tr></thead>
                  <tbody>
                    {(d.supplierScorecardTrends as Row[]).map((t, i) => (
                      <tr key={`${String(t.supplier_id)}-${String(t.month)}-${i}`}>
                        <td>{String(t.supplier_name)}</td><td className="mono-cell">{String(t.month)}</td>
                        <td className="col-num">{num(t.po_count)}</td><td className="col-num">{num(t.invoice_count)}</td>
                        <td className="col-num">{num(t.matched_count)}</td><td className="col-num">{aed(t.paid_fils)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="console-card">
            <h2>Add Supplier</h2>
            <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("create_supplier", { ...sup, contactName: sup.contactName || undefined, phone: sup.phone || undefined, email: sup.email || undefined, trn: sup.trn || undefined, category: sup.category || undefined, paymentTermsDays: Number(sup.terms || 30) }, "Supplier added.").then((b) => { if (b) setSup({ name: "", contactName: "", phone: "", email: "", trn: "", category: "", terms: "30" }); }); }}>
              <label className="field">Name<input value={sup.name} onChange={(e) => setSup({ ...sup, name: e.target.value })} required /></label>
              <label className="field">Contact person<input value={sup.contactName} onChange={(e) => setSup({ ...sup, contactName: e.target.value })} /></label>
              <label className="field">Phone<input value={sup.phone} onChange={(e) => setSup({ ...sup, phone: e.target.value })} /></label>
              <label className="field">Email<input value={sup.email} onChange={(e) => setSup({ ...sup, email: e.target.value })} type="email" /></label>
              <label className="field">TRN<input value={sup.trn} onChange={(e) => setSup({ ...sup, trn: e.target.value })} /></label>
              <label className="field">Category<input value={sup.category} onChange={(e) => setSup({ ...sup, category: e.target.value })} placeholder="Parts / Service" /></label>
              <label className="field">Payment terms (days)<input value={sup.terms} onChange={(e) => setSup({ ...sup, terms: e.target.value })} inputMode="numeric" placeholder="30" /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Add Supplier</button></div>
            </form>
          </div>
        </>
      )}

      {/* ------------------------------- REQUESTS ------------------------------- */}
      {tab === "Requests" && (
        <>
          <div className="console-card">
            <h2>New Purchase Request <span className="pill pill-blue">Stage 1</span></h2>
            <form onSubmit={(e) => { e.preventDefault(); post("create_pr", { jobId: pr.jobId || undefined, urgency: pr.urgency, justification: pr.justification || undefined, items: [{ sku: pr.sku || undefined, description: pr.description || undefined, qty: Number(pr.qty) }] }, "Purchase request submitted.").then((b) => { if (b) setPr({ jobId: pr.jobId, urgency: "normal", justification: "", sku: "", qty: "1", description: "" }); }); }}>
              <div className="console-grid">
                <label className="field">Job (optional)<select value={pr.jobId} onChange={(e) => setPr({ ...pr, jobId: e.target.value })}><option value="">—</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}</select></label>
                <label className="field">Urgency<select value={pr.urgency} onChange={(e) => setPr({ ...pr, urgency: e.target.value })}><option>low</option><option>normal</option><option>high</option><option>emergency</option></select></label>
                <label className="field">Part (SKU)<select value={pr.sku} onChange={(e) => setPr({ ...pr, sku: e.target.value })}><option value="">—</option>{products.map((p) => <option key={String(p.id)} value={String(p.sku)}>{String(p.sku)} · {String(p.name)}</option>)}</select></label>
                <label className="field">Quantity<input value={pr.qty} onChange={(e) => setPr({ ...pr, qty: e.target.value })} inputMode="decimal" required /></label>
                <label className="field">Description (if no SKU)<input value={pr.description} onChange={(e) => setPr({ ...pr, description: e.target.value })} placeholder="Or describe the item" /></label>
                <label className="field">Reason<input value={pr.justification} onChange={(e) => setPr({ ...pr, justification: e.target.value })} placeholder="Why this is needed" /></label>
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}><button type="submit" className="btn btn-primary" disabled={busy}>Submit Request</button></div>
            </form>
          </div>

          {(d.purchaseRequests as Row[]).length === 0 ? <p className="empty-state">No purchase requests yet.</p> : (d.purchaseRequests as Row[]).map((r) => (
            <div key={String(r.id)} className="po-card">
              <div className="po-head">
                <strong>{String(r.ref)}</strong>
                <span className={`pill pill-${pill(String(r.status))}`}>{String(r.status)}</span>
              </div>
              <div className="po-meta">
                <span>Requested: {timeDubai(r.created_at)}</span>
                <span>By: {String(r.requested_by_name ?? "—")}</span>
                <span>Urgency: {String(r.urgency)}</span>
                <span>{r.job_id ? "Job linked" : "No job"}</span>
                {r.justification && <span>Reason: {String(r.justification)}</span>}
              </div>
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>SKU</th><th>Description</th><th className="col-num">Qty</th></tr></thead>
                  <tbody>{(r.items as Row[]).map((it) => <tr key={String(it.id)}><td className="mono-cell">{String(it.sku ?? "—")}</td><td>{String(it.description)}</td><td className="col-num">{num(it.qty)}</td></tr>)}</tbody>
                </table>
              </div>
              {r.status === "Submitted" && (
                <div className="po-actions">
                  <div className="btn-row">
                    <input className="inline-input" style={{ width: 220 }} placeholder="Reason (required for reject)" value={prReasons[String(r.id)] ?? ""} onChange={(e) => setPrReasons({ ...prReasons, [String(r.id)]: e.target.value })} />
                    <button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("decide_pr", { id: r.id, action: "approve", override: true }, "Request approved (audited override).")}>Approve (audited override)</button>
                    <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => post("decide_pr", { id: r.id, action: "reject", reason: prReasons[String(r.id)] ?? "" }, "Request rejected.")}>Reject</button>
                  </div>
                  <p className="kit-note">The creator cannot approve their own request. Override is written to the audit log.</p>
                </div>
              )}
              {r.status === "Approved" && (
                <div className="po-actions">
                  <span className="kit-note">Convert to Purchase Order (stage 2)</span>
                  <div className="btn-row">
                    <label className="field" style={{ minWidth: 200 }}>Supplier
                      <select value={convertFor === r.id ? convertSup : ""} onChange={(e) => { setConvertFor(String(r.id)); setConvertSup(e.target.value); }}>
                        <option value="">Select supplier…</option>
                        {suppliers.map((s) => <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="console-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>SKU</th><th className="col-num">Qty</th><th className="col-num">Unit price (AED)</th></tr></thead>
                      <tbody>
                        {(r.items as Row[]).map((it) => (
                          <tr key={String(it.id)}>
                            <td className="mono-cell">{String(it.sku ?? "—")}</td><td className="col-num">{num(it.qty)}</td>
                            <td className="col-num"><input className="inline-input" value={convertPrices[String(it.id)] ?? ""} onChange={(e) => { setConvertFor(String(r.id)); setConvertPrices({ ...convertPrices, [String(it.id)]: e.target.value }); }} inputMode="decimal" placeholder="0.00" /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="btn-row">
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy || convertFor !== r.id || !convertSup} onClick={() => {
                      const lines = (r.items as Row[]).map((it) => ({ lineType: "Material", sku: it.sku, description: it.description, qty: num(it.qty), unitPriceFils: toFils(convertPrices[String(it.id)] ?? "") }));
                      post("convert_pr", { id: r.id, supplierId: convertSup, lines }, "Draft PO created from request.").then((b) => { if (b) { setConvertFor(null); setConvertSup(""); setConvertPrices({}); setTab("Purchase Orders"); } });
                    }}>Convert to Draft PO</button>
                  </div>
                </div>
              )}
              {r.status === "Rejected" && r.reason && <p className="kit-note">Rejected: {String(r.reason)}</p>}
              {r.status === "Converted" && <p className="kit-note">Converted to a purchase order. See the Purchase Orders tab.</p>}
            </div>
          ))}
        </>
      )}

      {/* ------------------------------- PURCHASE ORDERS ------------------------------- */}
      {tab === "Purchase Orders" && (
        <>
          <div className="console-card">
            <h2>New Purchase Order <span className="pill pill-blue">Stage 2 · Supplier &amp; Quote</span></h2>
            <form onSubmit={(e) => { e.preventDefault(); submitPo(); }}>
              <div className="console-grid">
                <label className="field">PO Type (required first choice)
                  <select value={poForm.poType} onChange={(e) => changePoType(e.target.value)}>
                    {PO_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <label className="field">Supplier<select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} required><option value="">Select…</option>{suppliers.map((s) => <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>)}</select></label>
                <label className="field">Job {poForm.poType !== "Inventory Purchase" ? "(required for Job Material & Subcontract)" : "(optional)"}
                  <select value={poForm.jobId} onChange={(e) => setPoForm({ ...poForm, jobId: e.target.value })}>
                    <option value="">—</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}
                  </select>
                </label>
                <label className="field">Cost centre<input value={poForm.costCentre} onChange={(e) => setPoForm({ ...poForm, costCentre: e.target.value })} placeholder="MAIN" /></label>
                <label className="field">VAT rate % (blank = settings {defaultVat}%)<input value={poForm.vatRate} onChange={(e) => setPoForm({ ...poForm, vatRate: e.target.value })} inputMode="decimal" placeholder={String(defaultVat)} /></label>
                <label className="field">Notes<input value={poForm.notes} onChange={(e) => setPoForm({ ...poForm, notes: e.target.value })} /></label>
                <label className="field">Expected delivery date<input value={poForm.expectedDeliveryDate} onChange={(e) => setPoForm({ ...poForm, expectedDeliveryDate: e.target.value })} type="date" /></label>
              </div>
              <h3>Lines</h3>
              {poForm.lines.map((l, i) => (
                <div key={i} className="line-row">
                  <label className="field">Type<select value={l.lineType} onChange={(e) => setPoForm({ ...poForm, lines: poForm.lines.map((x, xi) => xi === i ? { ...x, lineType: e.target.value as "Material" | "Service" } : x) })}><option>Material</option><option>Service</option></select></label>
                  {l.lineType === "Material" ? (
                    <label className="field">Part<select value={l.sku} onChange={(e) => { const p = products.find((x) => x.sku === e.target.value); setPoForm({ ...poForm, lines: poForm.lines.map((x, xi) => xi === i ? { ...x, sku: e.target.value, description: x.description || (p ? String(p.name) : ""), price: x.price || (p ? String(num(p.cost_fils) / 100) : "") } : x) }); }} required><option value="">Select…</option>{products.map((p) => <option key={String(p.id)} value={String(p.sku)}>{String(p.sku)} · {String(p.name)}</option>)}</select></label>
                  ) : (
                    <label className="field">Service<input value="" disabled placeholder="External service" /></label>
                  )}
                  <label className="field">Description<input value={l.description} onChange={(e) => setPoForm({ ...poForm, lines: poForm.lines.map((x, xi) => xi === i ? { ...x, description: e.target.value } : x) })} placeholder={l.lineType === "Service" ? "Hydraulic cylinder machining" : "Part description"} /></label>
                  <label className="field">Qty<input value={l.qty} onChange={(e) => setPoForm({ ...poForm, lines: poForm.lines.map((x, xi) => xi === i ? { ...x, qty: e.target.value } : x) })} inputMode="decimal" required /></label>
                  <label className="field">Unit price (AED)<input value={l.price} onChange={(e) => setPoForm({ ...poForm, lines: poForm.lines.map((x, xi) => xi === i ? { ...x, price: e.target.value } : x) })} inputMode="decimal" placeholder="0.00" required /></label>
                  <button type="button" className="btn btn-sm btn-danger" aria-label="Remove line" title="Remove line" onClick={() => setPoForm({ ...poForm, lines: poForm.lines.filter((_, xi) => xi !== i) })} disabled={poForm.lines.length <= 1}>×</button>
                </div>
              ))}
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => setPoForm({ ...poForm, lines: [...poForm.lines, emptyLine(poForm.poType === "Subcontract Service PO" ? "Service" : "Material")] })}>+ Add line</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>Create Draft PO</button>
              </div>
              <p className="kit-note">Inventory Purchase and Job Material Purchase take Material lines only. Subcontract Service PO takes Service lines only and adds no stock. Mixed PO needs both.</p>
            </form>
          </div>

          <h2 className="panel-title" style={{ margin: "6px 0 10px" }}>Purchase Orders ({pos.length})</h2>
          {pos.length === 0 ? <p className="empty-state">No purchase orders yet.</p> : pos.map((po) => {
            const lines: Row[] = po.lines ?? [];
            const matLines = lines.filter((l) => l.line_type === "Material");
            const svcLines = lines.filter((l) => l.line_type === "Service");
            const stage = Number(po.stage ?? 2);
            const inv = invForms[String(po.id)] ?? { invoiceNo: "", subtotal: "", vat: "", dueDate: "" };
            const invTotalFils = toFils(inv.subtotal) + toFils(inv.vat);
            return (
              <div key={String(po.id)} className="po-card">
                <div className="po-head">
                  <div>
                    <strong>{String(po.ref)}</strong> <span className="pill pill-blue">{String(po.po_type)}</span>{" "}
                    <span className={`pill pill-${pill(String(po.status))}`}>{String(po.status)}</span>{" "}
                    <span className={`pill pill-${pill(String(po.fulfilment))}`}>{String(po.fulfilment)}</span>
                    {po.invoice_status !== "None" && <span className={`pill pill-${pill(String(po.invoice_status))}`}>Invoice {String(po.invoice_status)}</span>}
                  </div>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span className="mono-cell">{aed(po.total_fils)}</span>
                    <a className="btn btn-sm" href={`/api/admin/procurement/purchase-orders/${String(po.id)}/pdf`} download>PO PDF</a>
                  </span>
                </div>
                <div className="po-meta">
                  <span>Supplier: {String(po.supplier_name ?? po.supplier)}</span>
                  {po.job_ref && <span>Job: {String(po.job_ref)}</span>}
                  {po.cost_centre && <span>Cost centre: {String(po.cost_centre)}</span>}
                  <span>Subtotal {aed(po.subtotal_fils)} + VAT {num(po.vat_rate)}% {aed(po.vat_fils)}</span>
                  <span>Created {timeDubai(po.created_at)}</span>
                  {po.expected_delivery_date && <span>Expected delivery: {dubaiDay(po.expected_delivery_date)}{po.status === "Approved" && !["Received", "Completed", "Service Accepted"].includes(String(po.fulfilment)) && dubaiDay(po.expected_delivery_date) < new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" }) ? " (overdue)" : ""}</span>}
                </div>
                <div className="stages" aria-label={`Stage ${stage} of 6`}>
                  {STAGES.map((label, i) => {
                    const n = i + 1;
                    const cls = n < stage || (stage === 6 && n === 6) ? "stage stage-done" : n === stage ? "stage stage-now" : "stage";
                    return <span key={label} className={cls}>{n}. {label}</span>;
                  })}
                </div>
                <div className="console-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Type</th><th>Part / Service</th><th className="col-num">Qty</th><th className="col-num">Unit Price</th><th className="col-num">Line Total</th><th className="col-num">Received / Done</th></tr></thead>
                    <tbody>
                      {lines.map((l) => (
                        <tr key={String(l.id)}>
                          <td><span className={`pill pill-${l.line_type === "Service" ? "amber" : "gray"}`}>{String(l.line_type)}</span></td>
                          <td className="col-wrap">{l.sku ? <span className="mono-cell">{String(l.sku)} · </span> : null}{String(l.description)}</td>
                          <td className="col-num">{num(l.qty)}</td>
                          <td className="col-num">{aed(l.unit_price_fils)}</td>
                          <td className="col-num">{aed(Math.round(num(l.qty) * num(l.unit_price_fils)))}</td>
                          <td className="col-num">{l.line_type === "Material" ? `${num(l.received_qty)} / ${num(l.qty)}` : l.service_done ? "Accepted" : "Pending"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {((d.goodsReceipts as Row[]).filter((g) => String(g.po_id) === String(po.id))).length > 0 && (
                  <div className="btn-row" style={{ marginTop: 8 }}>
                    <span className="kit-note">Goods receipts:</span>
                    {((d.goodsReceipts as Row[]).filter((g) => String(g.po_id) === String(po.id))).map((g) => (
                      <a key={String(g.id)} className="btn btn-sm" href={`/api/admin/procurement/goods-receipts/${String(g.id)}/pdf`} download>{String(g.ref)} PDF</a>
                    ))}
                  </div>
                )}
                {(po.invoices as Row[]).length > 0 && (
                  <div className="console-table-wrap" style={{ marginTop: 8 }}>
                    <table className="data-table">
                      <thead><tr><th>Supplier Invoice</th><th className="col-num">Subtotal</th><th className="col-num">VAT</th><th className="col-num">Total</th><th>Status</th><th>3-Way Match Note</th><th>PDF</th></tr></thead>
                      <tbody>
                        {(po.invoices as Row[]).map((iv) => (
                          <tr key={String(iv.id)}>
                            <td className="mono-cell">{String(iv.supplier_invoice_no)}</td>
                            <td className="col-num">{aed(iv.subtotal_fils)}</td><td className="col-num">{aed(iv.vat_fils)}</td><td className="col-num">{aed(iv.total_fils)}</td>
                            <td><span className={`pill pill-${pill(String(iv.status))}`}>{String(iv.status)}</span></td>
                            <td className="col-wrap">{String(iv.match_note ?? "—")}</td>
                            <td><a className="btn btn-sm" href={`/api/admin/accounting/supplier-invoices/${String(iv.id)}/pdf`} download>PDF</a></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="po-actions">
                  {po.status === "Draft" && (
                    <div className="btn-row">
                      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => post("submit_po", { id: po.id }, "PO submitted for approval. It now waits in the Approvals Inbox.")}>Submit for Approval</button>
                      <span className="kit-note">Stage 3: an approver decides in the Approvals Inbox. The creator cannot approve their own PO.</span>
                    </div>
                  )}
                  {po.status === "Submitted" && (
                    <div className="btn-row">
                      <Link className="btn btn-sm" href="/admin/approvals">Open Approvals Inbox</Link>
                      <span className="kit-note">Waiting for approval decision.</span>
                    </div>
                  )}
                  {po.status === "Rejected" && <p className="kit-note">Rejected in the Approvals Inbox. Create a new PO to correct it.</p>}
                  {po.status === "Approved" && (
                    <>
                      {matLines.length > 0 && (
                        <div className="po-action-block">
                          <span>Stage 4 · Goods Receipt (updates stock ledger)</span>
                          {matLines.map((l) => {
                            const remaining = num(l.qty) - num(l.received_qty);
                            if (remaining <= 0) return null;
                            return (
                              <div key={String(l.id)} className="btn-row">
                                <span className="mono-cell" style={{ fontSize: 12.5 }}>{String(l.sku)}</span>
                                <span style={{ fontSize: 12.5 }}>{String(l.description)} · open {remaining}</span>
                                <label className="field" style={{ width: 110 }}>Receive qty
                                  <input className="inline-input" style={{ width: 110 }} value={recvQty[String(l.id)] ?? String(remaining)} onChange={(e) => setRecvQty({ ...recvQty, [String(l.id)]: e.target.value })} inputMode="decimal" />
                                </label>
                                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => {
                                  const qty = Number(recvQty[String(l.id)] ?? remaining);
                                  post("receive_goods", { poId: po.id, lines: [{ lineId: l.id, qty }] }, "Goods received. Stock updated.").then((b) => { if (b) setRecvQty((m) => { const n = { ...m }; delete n[String(l.id)]; return n; }); });
                                }}>Receive</button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {svcLines.length > 0 && svcLines.some((l) => !l.service_done) && (
                        <div className="po-action-block">
                          <span>Stage 4 · Internal Service Acceptance (no stock entry)</span>
                          <div className="btn-row">
                            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("accept_service", { poId: po.id }, "Service accepted. Net cost goes to Job Cost when the invoice matches.")}>Accept Service</button>
                          </div>
                        </div>
                      )}
                      {po.invoice_status !== "Matched" && (
                        <div className="po-action-block">
                          <span>Stage 5 · Supplier Invoice &amp; 3-Way Matching</span>
                          <div className="btn-row">
                            <label className="field" style={{ width: 170 }}>Invoice number<input className="inline-input" style={{ width: 170 }} value={inv.invoiceNo} onChange={(e) => setInvForms({ ...invForms, [String(po.id)]: { ...inv, invoiceNo: e.target.value } })} placeholder="SI-1001" /></label>
                            <label className="field" style={{ width: 140 }}>Subtotal (AED)<input className="inline-input" style={{ width: 140 }} value={inv.subtotal} onChange={(e) => setInvForms({ ...invForms, [String(po.id)]: { ...inv, subtotal: e.target.value } })} inputMode="decimal" placeholder="0.00" /></label>
                            <label className="field" style={{ width: 140 }}>VAT (AED)<input className="inline-input" style={{ width: 140 }} value={inv.vat} onChange={(e) => setInvForms({ ...invForms, [String(po.id)]: { ...inv, vat: e.target.value } })} inputMode="decimal" placeholder="0.00" /></label>
                            <label className="field" style={{ width: 150 }}>Due date (blank = supplier terms)<input className="inline-input" style={{ width: 150 }} type="date" value={inv.dueDate} onChange={(e) => setInvForms({ ...invForms, [String(po.id)]: { ...inv, dueDate: e.target.value } })} /></label>
                            <span style={{ fontSize: 12.5, color: "#8fa9c4" }}>Total {aed(invTotalFils)}</span>
                            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !inv.invoiceNo} onClick={() => submitInvoice(po)}>Record &amp; Match Invoice</button>
                          </div>
                          <span className="kit-note">Matched invoices post a balanced journal entry and the job cost. A mismatch is saved as Discrepancy and posts nothing.</span>
                        </div>
                      )}
                      {po.invoice_status === "Matched" && (
                        <p className="kit-note">Stage 6 complete. Invoice matched, journal posted, job cost allocated where a job is linked.</p>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
