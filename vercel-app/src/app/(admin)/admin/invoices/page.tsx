"use client";
import { useEffect, useState } from "react";
import { moneyAed } from "@/lib/format";

export default function CustomerInvoicesPage() {
  const [d, setD] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ customerId: "", workOrderId: "", quoteId: "", subtotalAed: "", dueDate: "", notes: "" });
  const [payForm, setPayForm] = useState({ invoiceId: "", amountAed: "", method: "Bank Transfer", reference: "" });

  async function load() {
    const r = await fetch("/api/admin/invoices");
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Load failed.");
    setD(b);
  }
  useEffect(() => { load(); }, []);

  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/invoices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json();
    if (!r.ok) { setErr(b.error ?? "Failed."); return false; }
    setErr(""); setMsg(ok); load(); return true;
  }

  const k = (d?.kpis ?? {}) as Record<string, number>;
  const invoices = (d?.invoices ?? []) as Record<string, unknown>[];
  const payments = (d?.payments ?? []) as Record<string, unknown>[];
  const customers = (d?.customers ?? []) as Record<string, unknown>[];
  const jobs = (d?.jobs ?? []) as Record<string, unknown>[];
  const quotes = (d?.quotes ?? []) as Record<string, unknown>[];

  return (
    <section className="console">
      <div className="module-head">
        <h1>Customer Invoices &amp; Receivables (AR)</h1>
        <p className="module-sub">Issue VAT-configured customer invoices (from Quote, Job, or manual), record receipts, and track overdue AR.</p>
      </div>
      {err && <p role="alert" className="msg-err">{err}</p>}
      {msg && <p className="msg-ok">{msg}</p>}

      <div className="kpi-grid">
        <div className="kpi-card"><span className="kpi-label">Total Invoices</span><strong className="kpi-value">{k.totalInvoices ?? 0}</strong></div>
        <div className="kpi-card"><span className="kpi-label">Total Billed</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(k.billedFils ?? 0)}</strong></div>
        <div className="kpi-card"><span className="kpi-label">Collected</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(k.collectedFils ?? 0)}</strong></div>
        <div className="kpi-card"><span className="kpi-label">Outstanding AR</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(k.receivableFils ?? 0)}</strong></div>
        <div className="kpi-card"><span className="kpi-label">Overdue</span><strong className="kpi-value">{k.overdueCount ?? 0}</strong></div>
      </div>

      <div className="cc-bento-2" style={{ marginBottom: 16 }}>
        <div className="console-card" style={{ marginBottom: 0 }}>
          <h2>Issue Customer Invoice (VAT {k.vatRate ?? 0}%)</h2>
          <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await post({ op: "create_invoice", ...form }, "Invoice issued.")) setForm({ customerId: "", workOrderId: "", quoteId: "", subtotalAed: "", dueDate: "", notes: "" }); }}>
            <label className="field">Customer<select value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
            <label className="field">Work Order<select value={form.workOrderId} onChange={(e) => setForm({ ...form, workOrderId: e.target.value })}><option value="">— Optional —</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}</select></label>
            <label className="field">From Quote<select value={form.quoteId} onChange={(e) => { const q = quotes.find((x) => x.id === e.target.value); setForm({ ...form, quoteId: e.target.value, subtotalAed: q ? String(Number(q.subtotal_fils ?? 0) / 100) : form.subtotalAed, customerId: q?.customer_id ? String(q.customer_id) : form.customerId }); }}><option value="">— Optional —</option>{quotes.map((q) => <option key={String(q.id)} value={String(q.id)}>{String(q.quote_no)} · {String(q.title)}</option>)}</select></label>
            <label className="field">Subtotal (AED) *<input required type="number" step="0.01" min="0.01" value={form.subtotalAed} onChange={(e) => setForm({ ...form, subtotalAed: e.target.value })} /></label>
            <label className="field">Due Date<input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label>
            <label className="field">Notes<input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
            <div className="btn-row"><button type="submit" className="btn btn-primary">+ Issue Invoice</button></div>
          </form>
        </div>

        <div className="console-card" style={{ marginBottom: 0 }}>
          <h2>Record Customer Payment</h2>
          <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await post({ op: "record_payment", ...payForm }, "Payment recorded.")) setPayForm({ invoiceId: "", amountAed: "", method: "Bank Transfer", reference: "" }); }}>
            <label className="field">Invoice *<select required value={payForm.invoiceId} onChange={(e) => setPayForm({ ...payForm, invoiceId: e.target.value })}><option value="">— Select —</option>{invoices.filter((i) => !["Paid", "Void"].includes(String(i.status))).map((i) => <option key={String(i.id)} value={String(i.id)}>{String(i.invoice_no)} (Due {moneyAed(Number(i.total_fils) - Number(i.paid_fils))})</option>)}</select></label>
            <label className="field">Amount (AED) *<input required type="number" step="0.01" min="0.01" value={payForm.amountAed} onChange={(e) => setPayForm({ ...payForm, amountAed: e.target.value })} /></label>
            <label className="field">Method<select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}><option>Bank Transfer</option><option>Cash</option><option>Cheque</option><option>Card</option><option>Other</option></select></label>
            <label className="field">Reference<input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} /></label>
            <div className="btn-row"><button type="submit" className="btn btn-primary">+ Record Payment</button></div>
          </form>
        </div>
      </div>

      <div className="console-table-wrap" style={{ marginBottom: 16 }}>
        <table className="data-table">
          <thead><tr><th>Invoice #</th><th>Customer</th><th>Job / Quote</th><th>Due Date</th><th className="col-num">Subtotal</th><th className="col-num">VAT</th><th className="col-num">Total</th><th className="col-num">Paid</th><th>Status</th></tr></thead>
          <tbody>
            {invoices.length === 0 ? <tr><td colSpan={9} style={{ textAlign: "center", color: "#8fa9c4" }}>No customer invoices issued yet.</td></tr> : invoices.map((i) => (
              <tr key={String(i.id)}>
                <td className="mono">{String(i.invoice_no)}</td>
                <td>{String(i.customer_name ?? "—")}</td>
                <td className="mono">{String(i.job_ref ?? i.quote_no ?? "—")}</td>
                <td>{String(i.due_date)}</td>
                <td className="col-num">{moneyAed(Number(i.subtotal_fils ?? 0))}</td>
                <td className="col-num">{moneyAed(Number(i.vat_fils ?? 0))}</td>
                <td className="col-num"><strong>{moneyAed(Number(i.total_fils ?? 0))}</strong></td>
                <td className="col-num">{moneyAed(Number(i.paid_fils ?? 0))}</td>
                <td><span className={i.status === "Paid" ? "pill pill-green" : "pill pill-blue"}>{String(i.status)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {payments.length > 0 && (
        <div className="console-card">
          <h2>Recent Receipts ({payments.length})</h2>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Invoice #</th><th>Customer</th><th>Date</th><th>Method</th><th>Ref</th><th className="col-num">Amount</th></tr></thead>
              <tbody>{payments.map((p) => (
                <tr key={String(p.id)}>
                  <td className="mono">{String(p.invoice_no)}</td>
                  <td>{String(p.customer_name ?? "—")}</td>
                  <td>{String(p.paid_date)}</td>
                  <td>{String(p.method)}</td>
                  <td className="mono">{String(p.reference ?? "—")}</td>
                  <td className="col-num">{moneyAed(Number(p.amount_fils ?? 0))}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
