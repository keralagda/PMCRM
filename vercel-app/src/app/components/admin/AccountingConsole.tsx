"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { moneyAed, timeDubai, dubaiDay } from "@/lib/format";

type Row = Record<string, any>;
type JLine = { accountCode: string; debit: string; credit: string };
const TABS = ["Job Profitability", "Journal", "Supplier Invoices", "Accounts & VAT", "Budgets", "Expenses"] as const;

const aed = (fils: unknown) => moneyAed(Number(fils ?? 0));
const toFils = (value: string) => Math.round(Number(value || 0) * 100);
const num = (value: unknown) => Number(value ?? 0);

function pill(status: string): string {
  const v = String(status ?? "").toLowerCase();
  if (["active", "approved", "matched", "reimbursed", "posted", "ok"].includes(v)) return "green";
  if (["rejected", "discrepancy", "blocked"].includes(v)) return "red";
  if (["submitted", "under review", "recorded", "draft", "pending"].includes(v)) return "amber";
  return "gray";
}

export default function AccountingConsole() {
  const [d, setD] = useState<Row | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("Job Profitability");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const [rev, setRev] = useState({ jobId: "", invoiceRef: "", description: "", amount: "" });
  const emptyJLine: JLine = { accountCode: "", debit: "", credit: "" };
  const [jForm, setJForm] = useState({ entryDate: "", memo: "", costCentre: "", jobId: "", lines: [emptyJLine, emptyJLine] as JLine[] });
  const [bud, setBud] = useState({ costCentre: "", period: "", amount: "", note: "" });
  const [acct, setAcct] = useState({ code: "", name: "", type: "Asset" });
  const [cc, setCc] = useState({ code: "", name: "" });
  const [vat, setVat] = useState({ rate: "", recoverable: false });
  const [pay, setPay] = useState({ invoiceId: "", amount: "", date: "", method: "Bank Transfer", reference: "", note: "" });
  const [cred, setCred] = useState({ invoiceId: "", amount: "", date: "", reason: "" });
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/accounting");
      const b = await r.json();
      if (!r.ok) return setLoadErr(b.error ?? "Load failed.");
      setD(b);
      setLoadErr("");
      if (b.settings) setVat({ rate: String(b.settings.vat_rate ?? 0), recoverable: !!b.settings.vat_recoverable });
    } catch {
      setLoadErr("Could not reach the server.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(url: string, body: Row, okMsg: string, after?: (b: Row) => string | void) {
    setBusy(true); setErr(""); setMsg("");
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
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
  if (!d) return <p className="module-sub">Loading accounting…</p>;

  const accounts: Row[] = d.accounts;
  const costCentres: Row[] = d.costCentres;
  const jobs: Row[] = d.profitability;
  const entries: Row[] = d.journalEntries;
  const expenses: Row[] = d.expenses;
  const trial: Row[] = d.trialBalance;
  const totalRev = jobs.reduce((s, j) => s + num(j.revenue_fils), 0);
  const totalCost = jobs.reduce((s, j) => s + num(j.cost_fils), 0);
  const gross = totalRev - totalCost;
  const journalDebit = jForm.lines.reduce((s, l) => s + toFils(l.debit), 0);
  const journalCredit = jForm.lines.reduce((s, l) => s + toFils(l.credit), 0);

  return (
    <section className="console">
      <header className="module-head">
        <h1>Accounting &amp; Profitability</h1>
        <p className="module-sub">Double-entry ledger, job profitability, VAT and expense approvals. Field staff never see this data.</p>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Job Revenue</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(totalRev)}</strong><span className="kpi-note">Net of VAT</span></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Recognized Job Cost</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(totalCost)}</strong><span className="kpi-note">From matched invoices &amp; expenses</span></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Gross Profit</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(gross)}</strong><span className="kpi-note">{totalRev > 0 ? `${Math.round((gross / totalRev) * 1000) / 10}% margin` : "No revenue yet"}</span></div>
        <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Journal Entries</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{entries.length}</strong><span className="kpi-note">All posted and balanced</span></div>
      </div>

      <div className="console-tabs" role="tablist" aria-label="Accounting sections">
        {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className="console-tab" onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {err && <p className="msg-err" role="alert">{err}</p>}
      {msg && <p className="msg-ok" role="status">{msg}</p>}

      {/* ------------------------- JOB PROFITABILITY ------------------------- */}
      {tab === "Job Profitability" && (
        <>
          <div className="console-card">
            <h2>Job Profitability</h2>
            <p className="module-sub">Job Revenue − Recognized Job Costs = Gross Profit. Costs come from matched supplier invoices and approved expenses. PO commitments are never counted.</p>
            {jobs.length === 0 ? <p className="empty-state">No jobs yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Job #</th><th>Title</th><th>Customer</th><th>State</th><th className="col-num">Revenue</th><th className="col-num">Cost</th><th className="col-num">Gross Profit</th><th className="col-num">Margin</th></tr></thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={String(j.id)}>
                        <td className="mono-cell">{String(j.ref)}</td><td>{String(j.title)}</td><td>{String(j.customer ?? "—")}</td>
                        <td><span className={`pill pill-${pill(String(j.visit_state))}`}>{String(j.visit_state)}</span></td>
                        <td className="col-num">{aed(j.revenue_fils)}</td><td className="col-num">{aed(j.cost_fils)}</td>
                        <td className="col-num">{aed(j.gross_fils)}</td>
                        <td className="col-num">{j.margin_pct === null || j.margin_pct === undefined ? "—" : `${j.margin_pct}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="console-card">
            <h2>Post Customer Invoice (Job Revenue)</h2>
            <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("/api/admin/accounting", { op: "post_revenue", jobId: rev.jobId, invoiceRef: rev.invoiceRef || undefined, description: rev.description || undefined, amountFils: toFils(rev.amount) }, "Revenue posted. Journal entry created.", (b) => `Revenue posted. Journal ${b.journal?.ref ?? ""} created.`).then((b) => { if (b) setRev({ jobId: rev.jobId, invoiceRef: "", description: "", amount: "" }); }); }}>
              <label className="field">Job<select value={rev.jobId} onChange={(e) => setRev({ ...rev, jobId: e.target.value })} required><option value="">Select…</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}</select></label>
              <label className="field">Customer invoice ref<input value={rev.invoiceRef} onChange={(e) => setRev({ ...rev, invoiceRef: e.target.value })} placeholder="CINV-100" /></label>
              <label className="field">Description<input value={rev.description} onChange={(e) => setRev({ ...rev, description: e.target.value })} placeholder="Repair job" /></label>
              <label className="field">Amount net (AED)<input value={rev.amount} onChange={(e) => setRev({ ...rev, amount: e.target.value })} inputMode="decimal" required placeholder="0.00" /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Post Revenue</button></div>
            </form>
            <p className="kit-note">VAT is added from the VAT rate in Accounts &amp; VAT ({String(d.settings?.vat_rate ?? 0)}%). Revenue is stored net of VAT.</p>
          </div>
        </>
      )}

      {/* ------------------------------- JOURNAL ------------------------------- */}
      {tab === "Journal" && (
        <>
          <div className="console-card">
            <h2>Manual Journal Entry</h2>
            <form onSubmit={(e) => { e.preventDefault(); post("/api/admin/accounting", { op: "post_journal", entryDate: jForm.entryDate || undefined, memo: jForm.memo, costCentre: jForm.costCentre || undefined, jobId: jForm.jobId || undefined, lines: jForm.lines.map((l) => ({ accountCode: l.accountCode, debitFils: toFils(l.debit), creditFils: toFils(l.credit) })) }, "Journal posted.", (b) => `Journal ${b.ref ?? ""} posted.`).then((b) => { if (b) setJForm({ entryDate: "", memo: "", costCentre: "", jobId: "", lines: [emptyJLine, emptyJLine] }); }); }}>
              <div className="console-grid">
                <label className="field">Date (blank = today)<input type="date" value={jForm.entryDate} onChange={(e) => setJForm({ ...jForm, entryDate: e.target.value })} /></label>
                <label className="field">Memo<input value={jForm.memo} onChange={(e) => setJForm({ ...jForm, memo: e.target.value })} required placeholder="What is this entry for?" /></label>
                <label className="field">Cost centre<select value={jForm.costCentre} onChange={(e) => setJForm({ ...jForm, costCentre: e.target.value })}><option value="">—</option>{costCentres.map((c) => <option key={String(c.id)} value={String(c.code)}>{String(c.code)} · {String(c.name)}</option>)}</select></label>
                <label className="field">Job (optional)<select value={jForm.jobId} onChange={(e) => setJForm({ ...jForm, jobId: e.target.value })}><option value="">—</option>{jobs.map((j) => <option key={String(j.id)} value={String(j.id)}>{String(j.ref)} · {String(j.title)}</option>)}</select></label>
              </div>
              <h3>Lines</h3>
              {jForm.lines.map((l, i) => (
                <div key={i} className="line-row-journal">
                  <label className="field">Account<select value={l.accountCode} onChange={(e) => setJForm({ ...jForm, lines: jForm.lines.map((x, xi) => xi === i ? { ...x, accountCode: e.target.value } : x) })} required><option value="">Select…</option>{accounts.map((a) => <option key={String(a.id)} value={String(a.code)}>{String(a.code)} · {String(a.name)}</option>)}</select></label>
                  <label className="field">Debit (AED)<input value={l.debit} onChange={(e) => setJForm({ ...jForm, lines: jForm.lines.map((x, xi) => xi === i ? { ...x, debit: e.target.value } : x) })} inputMode="decimal" /></label>
                  <label className="field">Credit (AED)<input value={l.credit} onChange={(e) => setJForm({ ...jForm, lines: jForm.lines.map((x, xi) => xi === i ? { ...x, credit: e.target.value } : x) })} inputMode="decimal" /></label>
                  <button type="button" className="btn btn-sm btn-danger" aria-label="Remove line" title="Remove line" onClick={() => setJForm({ ...jForm, lines: jForm.lines.filter((_, xi) => xi !== i) })} disabled={jForm.lines.length <= 2}>×</button>
                </div>
              ))}
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-sm" onClick={() => setJForm({ ...jForm, lines: [...jForm.lines, { ...emptyJLine }] })}>+ Add line</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>Post Journal</button>
                <span style={{ fontSize: 12.5 }} className={journalDebit === journalCredit && journalDebit > 0 ? "msg-ok" : "msg-err"}>
                  Debit {aed(journalDebit)} · Credit {aed(journalCredit)} · {journalDebit === journalCredit && journalDebit > 0 ? "Balanced" : "Not balanced"}
                </span>
              </div>
            </form>
          </div>

          <div className="console-card">
            <h2>Journal Entries</h2>
            {entries.length === 0 ? <p className="empty-state">No journal entries yet. Post revenue, match a supplier invoice, or add a manual entry.</p> : entries.map((e) => {
              const lines: Row[] = e.lines ?? [];
              return (
                <div key={String(e.id)} className="po-card">
                  <div className="po-head">
                    <div><strong>{String(e.ref)}</strong> <span className="pill pill-blue">{String(e.source_type ?? "Manual")}</span></div>
                    <span className="col-time" style={{ fontSize: 12, color: "#8fa9c4" }}>{String(e.entry_date).slice(0, 10)} · {timeDubai(e.created_at)}</span>
                  </div>
                  <div className="po-meta">
                    <span>{String(e.memo ?? "—")}</span>
                    {e.cost_centre && <span>Cost centre: {String(e.cost_centre)}</span>}
                  </div>
                  <div className="console-table-wrap">
                    <table className="data-table">
                      <thead><tr><th>Account</th><th className="col-num">Debit</th><th className="col-num">Credit</th></tr></thead>
                      <tbody>
                        {lines.map((l) => (
                          <tr key={String(l.id)}>
                            <td className="mono-cell">{String(l.account_code)}</td>
                            <td className="col-num">{num(l.debit_fils) > 0 ? aed(l.debit_fils) : "—"}</td>
                            <td className="col-num">{num(l.credit_fils) > 0 ? aed(l.credit_fils) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* --------------------------- SUPPLIER INVOICES --------------------------- */}
      {tab === "Supplier Invoices" && (
        <>
        <div className="console-card">
          <h2>Supplier Invoices &amp; 3-Way Matching</h2>
          <p className="module-sub">Invoices are recorded on a Purchase Order. Only a matched invoice posts to the ledger and job cost. Payments can be recorded only on matched invoices.</p>
          {(() => {
            const invs = d.supplierInvoices as Row[];
            const payable = invs.filter((i) => i.status === "Matched");
            const totalPayable = payable.reduce((s, i) => s + num(i.total_fils), 0);
            const totalPaid = payable.reduce((s, i) => s + num(i.paid_fils), 0);
            return (
              <div className="kpi-grid" style={{ marginBottom: 12 }}>
                <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Total Payable (Matched)</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(totalPayable)}</strong></div>
                <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Paid</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(totalPaid)}</strong></div>
                <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Still Payable</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{aed(totalPayable - totalPaid)}</strong></div>
                <div className="kpi-card"><div className="kpi-top"><span className="kpi-label">Overdue Invoices</span><span className="kpi-dot" aria-hidden="true" /></div><strong className="kpi-value">{invs.filter((i) => num(i.days_overdue) > 0).length}</strong><span className="kpi-note">Past due date, still payable</span></div>
              </div>
            );
          })()}
          {(d.supplierInvoices as Row[]).length === 0 ? (
            <p className="empty-state">No supplier invoices yet. Open <Link className="table-link" href="/admin/inventory">Inventory &amp; Procurement</Link> and record one on an approved PO.</p>
          ) : (
            <div className="console-table-wrap">
              <table className="data-table">
                <thead><tr><th>Invoice</th><th>PO</th><th>Supplier</th><th className="col-num">Subtotal</th><th className="col-num">VAT</th><th className="col-num">Total (Payable)</th><th>Status</th><th className="col-num">Paid</th><th className="col-num">Still Payable</th><th>Payment</th><th>Due Date</th><th>Overdue</th><th>Match Note</th><th>Recorded</th><th>PDF</th></tr></thead>
                <tbody>
                  {(d.supplierInvoices as Row[]).map((iv) => (
                    <tr key={String(iv.id)}>
                      <td className="mono-cell">{String(iv.supplier_invoice_no)}</td>
                      <td className="mono-cell">{String(iv.po_ref)}</td>
                      <td>{String(iv.supplier_name ?? iv.supplier ?? "—")}</td>
                      <td className="col-num">{aed(iv.subtotal_fils)}</td>
                      <td className="col-num">{aed(iv.vat_fils)}</td>
                      <td className="col-num">{aed(iv.total_fils)}</td>
                      <td><span className={`pill pill-${pill(String(iv.status))}`}>{String(iv.status)}</span></td>
                      <td className="col-num">{aed(iv.paid_fils)}</td>
                      <td className="col-num">{iv.payment_status === "Not Payable" ? "—" : aed(iv.remaining_fils)}</td>
                      <td><span className={`pill pill-${String(iv.payment_status) === "Paid" ? "green" : String(iv.payment_status) === "Part Paid" ? "amber" : String(iv.payment_status) === "Unpaid" ? "red" : "gray"}`}>{String(iv.payment_status)}</span></td>
                      <td className="col-time">{iv.due_date ? dubaiDay(iv.due_date) : "—"}</td>
                      <td>{num(iv.days_overdue) > 0 ? <span className="pill pill-red">{num(iv.days_overdue)} days</span> : "—"}</td>
                      <td className="col-wrap">{String(iv.match_note ?? "—")}</td>
                      <td className="col-time">{timeDubai(iv.recorded_at)}</td>
                      <td><a className="btn btn-sm" href={`/api/admin/accounting/supplier-invoices/${String(iv.id)}/pdf`} download>PDF</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="console-card">
          <h2>Record Payment</h2>
          <p className="module-sub">Only matched invoices with an amount still payable are listed. Each payment posts Dr Accounts Payable / Cr Cash.</p>
          {(() => {
            const open = (d.supplierInvoices as Row[]).filter((i) => i.status === "Matched" && num(i.remaining_fils) > 0);
            if (open.length === 0) return <p className="empty-state">No matched invoice is still waiting for payment.</p>;
            const selected = open.find((i) => String(i.id) === pay.invoiceId);
            return (
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("/api/admin/accounting", { op: "record_payment", invoiceId: pay.invoiceId, amountFils: toFils(pay.amount), paymentDate: pay.date || undefined, method: pay.method, reference: pay.reference || undefined, note: pay.note || undefined }, "Payment recorded.", (b) => `Payment recorded. Journal ${b.journal?.ref ?? ""} posted. ${b.invoice?.payment_status === "Paid" ? "Invoice is now fully Paid." : `Still payable: ${aed(b.invoice?.remaining_fils)}.`}`).then((b) => { if (b) setPay({ invoiceId: "", amount: "", date: "", method: "Bank Transfer", reference: "", note: "" }); }); }}>
                <label className="field">Matched invoice<select value={pay.invoiceId} onChange={(e) => setPay({ ...pay, invoiceId: e.target.value })} required><option value="">Select…</option>{open.map((i) => <option key={String(i.id)} value={String(i.id)}>{String(i.supplier_invoice_no)} · {String(i.supplier_name ?? i.supplier ?? "—")} · still payable {aed(i.remaining_fils)}</option>)}</select></label>
                <label className="field">Amount (AED){selected && <span className="kit-note"> Still payable {aed(selected.remaining_fils)}.</span>}<input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} inputMode="decimal" required placeholder="0.00" /></label>
                <label className="field">Date<input value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} type="date" /></label>
                <label className="field">Method<select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}><option>Bank Transfer</option><option>Cash</option><option>Cheque</option><option>Card</option><option>Other</option></select></label>
                <label className="field">Reference<input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="Bank ref / cheque no." /></label>
                <label className="field">Note<input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></label>
                <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Record Payment</button></div>
              </form>
            );
          })()}
        </div>

        <div className="console-card">
          <h2>Payments</h2>
          {(d.supplierInvoicePayments as Row[]).length === 0 ? <p className="empty-state">No payments recorded yet.</p> : (
            <div className="console-table-wrap">
              <table className="data-table">
                <thead><tr><th>Invoice</th><th>PO</th><th>Supplier</th><th>Date</th><th className="col-num">Amount</th><th>Method</th><th>Reference</th><th>Journal</th><th>Reconciled</th><th>Note</th><th>Action</th></tr></thead>
                <tbody>
                  {(d.supplierInvoicePayments as Row[]).map((p) => (
                    <tr key={String(p.id)}>
                      <td className="mono-cell">{String(p.supplier_invoice_no)}</td>
                      <td className="mono-cell">{String(p.po_ref)}</td>
                      <td>{String(p.supplier_name ?? "—")}</td>
                      <td className="col-time">{p.payment_date ? dubaiDay(p.payment_date) : "—"}</td>
                      <td className="col-num">{aed(p.amount_fils)}</td>
                      <td>{String(p.method)}</td>
                      <td className="mono-cell">{String(p.reference ?? "—")}</td>
                      <td className="mono-cell">{String(p.journal_ref ?? "—")}</td>
                      <td><span className={`pill pill-${p.reconciled ? "green" : "amber"}`}>{p.reconciled ? "Yes" : "No"}</span></td>
                      <td className="col-wrap">{String(p.note ?? "—")}</td>
                      <td><button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("/api/admin/accounting", { op: "reconcile_payment", id: p.id, reconciled: !p.reconciled }, p.reconciled ? "Reconciliation cleared." : "Payment reconciled against bank records.")}>{p.reconciled ? "Clear" : "Reconcile"}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="console-card">
          <h2>Record Credit Note</h2>
          <p className="module-sub">A credit note reduces what is still payable on a matched invoice. It posts Dr Accounts Payable / Cr Inventory or Job Cost, and the reason is required.</p>
          {(() => {
            const open = (d.supplierInvoices as Row[]).filter((i) => i.status === "Matched" && num(i.remaining_fils) > 0);
            if (open.length === 0) return <p className="empty-state">No matched invoice has an amount still payable.</p>;
            const selected = open.find((i) => String(i.id) === cred.invoiceId);
            return (
              <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("/api/admin/accounting", { op: "record_credit_note", invoiceId: cred.invoiceId, amountFils: toFils(cred.amount), creditDate: cred.date || undefined, reason: cred.reason }, "Credit note recorded.", (b) => `Credit note recorded. Journal ${b.journal?.ref ?? ""} posted. Still payable: ${aed(b.remaining_fils)}.`).then((b) => { if (b) setCred({ invoiceId: "", amount: "", date: "", reason: "" }); }); }}>
                <label className="field">Matched invoice<select value={cred.invoiceId} onChange={(e) => setCred({ ...cred, invoiceId: e.target.value })} required><option value="">Select…</option>{open.map((i) => <option key={String(i.id)} value={String(i.id)}>{String(i.supplier_invoice_no)} · {String(i.supplier_name ?? i.supplier ?? "—")} · still payable {aed(i.remaining_fils)}</option>)}</select></label>
                <label className="field">Amount (AED){selected && <span className="kit-note"> Still payable {aed(selected.remaining_fils)}.</span>}<input value={cred.amount} onChange={(e) => setCred({ ...cred, amount: e.target.value })} inputMode="decimal" required placeholder="0.00" /></label>
                <label className="field">Date<input value={cred.date} onChange={(e) => setCred({ ...cred, date: e.target.value })} type="date" /></label>
                <label className="field">Reason (required)<input value={cred.reason} onChange={(e) => setCred({ ...cred, reason: e.target.value })} required placeholder="Returned goods / price correction" /></label>
                <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Record Credit Note</button></div>
              </form>
            );
          })()}
        </div>

        <div className="console-card">
          <h2>Credit Notes</h2>
          {(d.creditNotes as Row[]).length === 0 ? <p className="empty-state">No credit notes yet.</p> : (
            <div className="console-table-wrap">
              <table className="data-table">
                <thead><tr><th>Invoice</th><th>PO</th><th>Supplier</th><th>Date</th><th className="col-num">Amount</th><th>Reason</th><th>Journal</th></tr></thead>
                <tbody>
                  {(d.creditNotes as Row[]).map((c) => (
                    <tr key={String(c.id)}>
                      <td className="mono-cell">{String(c.supplier_invoice_no)}</td><td className="mono-cell">{String(c.po_ref)}</td>
                      <td>{String(c.supplier_name ?? "—")}</td><td className="col-time">{c.credit_date ? dubaiDay(c.credit_date) : "—"}</td>
                      <td className="col-num">{aed(c.amount_fils)}</td><td className="col-wrap">{String(c.reason)}</td>
                      <td className="mono-cell">{String(c.journal_ref ?? "—")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </>
      )}

      {/* --------------------------- ACCOUNTS & VAT --------------------------- */}
      {tab === "Accounts & VAT" && (
        <>
          <div className="console-card">
            <h2>Chart of Accounts &amp; Trial Balance</h2>
            <div className="console-table-wrap">
              <table className="data-table">
                <thead><tr><th>Code</th><th>Account</th><th>Type</th><th className="col-num">Debit</th><th className="col-num">Credit</th></tr></thead>
                <tbody>
                  {accounts.map((a) => {
                    const tb = trial.find((t) => String(t.account_code) === String(a.code));
                    return (
                      <tr key={String(a.id)}>
                        <td className="mono-cell">{String(a.code)}</td><td>{String(a.name)}</td><td>{String(a.account_type)}</td>
                        <td className="col-num">{tb && num(tb.debit_fils) > 0 ? aed(tb.debit_fils) : "—"}</td>
                        <td className="col-num">{tb && num(tb.credit_fils) > 0 ? aed(tb.credit_fils) : "—"}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td colSpan={3}><strong>Trial Balance Total</strong></td>
                    <td className="col-num"><strong>{aed(trial.reduce((s, t) => s + num(t.debit_fils), 0))}</strong></td>
                    <td className="col-num"><strong>{aed(trial.reduce((s, t) => s + num(t.credit_fils), 0))}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <form className="console-grid" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); post("/api/admin/finance", { op: "add_account", code: acct.code, name: acct.name, accountType: acct.type }, "Account added.").then((b) => { if (b) setAcct({ code: "", name: "", type: "Asset" }); }); }}>
              <label className="field">Code<input value={acct.code} onChange={(e) => setAcct({ ...acct, code: e.target.value })} placeholder="5300" required /></label>
              <label className="field">Account name<input value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} required /></label>
              <label className="field">Type<select value={acct.type} onChange={(e) => setAcct({ ...acct, type: e.target.value })}><option>Asset</option><option>Liability</option><option>Equity</option><option>Revenue</option><option>Expense</option></select></label>
              <div className="btn-row"><button type="submit" className="btn" disabled={busy}>Add Account</button></div>
            </form>
          </div>

          <div className="console-card">
            <h2>VAT Settings</h2>
            <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("/api/admin/finance", { op: "save_settings", vatRate: Number(vat.rate), vatRecoverable: vat.recoverable }, "VAT settings saved."); }}>
              <label className="field">VAT rate %<input value={vat.rate} onChange={(e) => setVat({ ...vat, rate: e.target.value })} inputMode="decimal" required /></label>
              <label className="field" style={{ justifyContent: "flex-end" }}>
                <span><input type="checkbox" checked={vat.recoverable} onChange={(e) => setVat({ ...vat, recoverable: e.target.checked })} /> VAT is recoverable (input VAT goes to 1300 VAT Input)</span>
              </label>
              <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Save VAT Settings</button></div>
            </form>
            <p className="kit-note">The VAT rate is never hardcoded. It is used on new POs, revenue invoices and reports. When VAT is not recoverable, it is added to cost.</p>
          </div>

          <div className="console-card">
            <h2>Cost Centres</h2>
            {costCentres.length === 0 ? <p className="empty-state">No cost centres yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Code</th><th>Name</th></tr></thead>
                  <tbody>{costCentres.map((c) => <tr key={String(c.id)}><td className="mono-cell">{String(c.code)}</td><td>{String(c.name)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <form className="console-grid" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); post("/api/admin/finance", { op: "add_cost_centre", code: cc.code, name: cc.name }, "Cost centre added.").then((b) => { if (b) setCc({ code: "", name: "" }); }); }}>
              <label className="field">Code<input value={cc.code} onChange={(e) => setCc({ ...cc, code: e.target.value })} placeholder="WORKSHOP" required /></label>
              <label className="field">Name<input value={cc.name} onChange={(e) => setCc({ ...cc, name: e.target.value })} placeholder="Workshop" required /></label>
              <div className="btn-row"><button type="submit" className="btn" disabled={busy}>Add Cost Centre</button></div>
            </form>
          </div>
        </>
      )}

      {/* ------------------------------- BUDGETS ------------------------------- */}
      {tab === "Budgets" && (
        <>
          <div className="console-card">
            <h2>Budget vs Actual (by cost centre and month)</h2>
            {(d.budgets as Row[]).length === 0 ? <p className="empty-state">No budgets yet.</p> : (
              <div className="console-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Cost Centre</th><th>Period</th><th className="col-num">Budget</th><th className="col-num">Actual Debit</th><th className="col-num">Forecast (open POs + still payable)</th><th className="col-num">Variance</th><th>Note</th></tr></thead>
                  <tbody>
                    {(d.budgets as Row[]).map((b) => {
                      const fc = (d.budgetForecast as Row[]).find((f) => String(f.cost_centre) === String(b.cost_centre));
                      return (
                      <tr key={String(b.id)}>
                        <td className="mono-cell">{String(b.cost_centre)}</td><td className="mono-cell">{String(b.period)}</td>
                        <td className="col-num">{aed(b.amount_fils)}</td><td className="col-num">{aed(b.actual_fils)}</td>
                        <td className="col-num">{fc ? aed(fc.forecast_fils) : aed(0)}</td>
                        <td className="col-num">{aed(num(b.amount_fils) - num(b.actual_fils))}</td>
                        <td className="col-wrap">{String(b.note ?? "—")}</td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="console-card">
            <h2>Set Budget</h2>
            <form className="console-grid" onSubmit={(e) => { e.preventDefault(); post("/api/admin/accounting", { op: "save_budget", costCentre: bud.costCentre, period: bud.period, amountFils: toFils(bud.amount), note: bud.note || undefined }, "Budget saved.").then((b) => { if (b) setBud({ costCentre: bud.costCentre, period: bud.period, amount: "", note: "" }); }); }}>
              <label className="field">Cost centre<input value={bud.costCentre} onChange={(e) => setBud({ ...bud, costCentre: e.target.value })} required placeholder={String(d.settings?.cost_centre_default ?? "MAIN")} /></label>
              <label className="field">Period (YYYY-MM)<input value={bud.period} onChange={(e) => setBud({ ...bud, period: e.target.value })} required placeholder="2026-12" /></label>
              <label className="field">Budget (AED)<input value={bud.amount} onChange={(e) => setBud({ ...bud, amount: e.target.value })} inputMode="decimal" required placeholder="0.00" /></label>
              <label className="field">Note<input value={bud.note} onChange={(e) => setBud({ ...bud, note: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary" disabled={busy}>Save Budget</button></div>
            </form>
            <p className="kit-note">Actual debit is the sum of journal debits tagged with this cost centre in that month.</p>
          </div>
        </>
      )}

      {/* ------------------------------- EXPENSES ------------------------------- */}
      {tab === "Expenses" && (
        <div className="console-card">
          <h2>Expense Approvals</h2>
          <p className="module-sub">Approving an expense posts a journal entry (Dr Expenses / Cr Accounts Payable). A job-linked expense also becomes a recognized job cost.</p>
          {expenses.length === 0 ? <p className="empty-state">No expenses yet.</p> : (
            <div className="console-table-wrap">
              <table className="data-table">
                <thead><tr><th>Date</th><th>Category</th><th>Merchant</th><th>Staff</th><th>Job</th><th className="col-num">Amount</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {expenses.map((e) => (
                    <tr key={String(e.id)}>
                      <td className="col-time">{String(e.expense_date).slice(0, 10)}</td>
                      <td>{String(e.category)}</td><td>{String(e.merchant)}</td><td>{String(e.staff ?? "—")}</td><td className="mono-cell">{String(e.job_ref ?? "—")}</td>
                      <td className="col-num">{aed(e.amount_fils)}</td>
                      <td><span className={`pill pill-${pill(String(e.status))}`}>{String(e.status)}</span></td>
                      <td>
                        {["Submitted", "Under Review"].includes(String(e.status)) && (
                          <div className="btn-row">
                            <button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("/api/admin/accounting", { op: "decide_expense", id: e.id, action: "approve" }, "Expense approved. Journal posted.", (b) => `Expense approved. Journal ${b.journal?.ref ?? ""} posted.`)}>Approve</button>
                            <input className="inline-input" style={{ width: 130 }} placeholder="Reject reason" value={rejectReasons[String(e.id)] ?? ""} onChange={(ev) => setRejectReasons({ ...rejectReasons, [String(e.id)]: ev.target.value })} />
                            <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => post("/api/admin/accounting", { op: "decide_expense", id: e.id, action: "reject", reason: rejectReasons[String(e.id)] ?? "" }, "Expense rejected.")}>Reject</button>
                          </div>
                        )}
                        {String(e.status) === "Approved" && (
                          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => post("/api/admin/accounting", { op: "decide_expense", id: e.id, action: "reimburse" }, "Expense marked reimbursed. Journal posted.", (b) => `Expense reimbursed. Journal ${b.journal?.ref ?? ""} posted.`)}>Mark Reimbursed</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
