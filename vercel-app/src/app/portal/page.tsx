import Link from "next/link";
import { q } from "@/lib/db";
import { getStaffContext } from "@/lib/auth-field";
import { moneyAed } from "@/lib/format";

export const dynamic = "force-dynamic";

/** Tenant-scoped Customer Portal overview (read-only). */
export default async function CustomerPortalPage() {
  const ctx = await getStaffContext();
  if (!ctx) {
    return (
      <section className="card" style={{ maxWidth: 640, margin: "40px auto" }}>
        <h1 style={{ marginTop: 0 }}>Customer Portal</h1>
        <p style={{ color: "var(--muted)" }}>Please sign in to view your machines, service requests, quotes, invoices, and AMC coverage.</p>
        <Link href="/login" className="btn btn-primary">Sign In</Link>
      </section>
    );
  }
  const o = ctx.owner;
  const [machines, jobs, quotes, contracts, invoices] = await Promise.all([
    q(o, "select id, serial, make, model, status from machines where owner_id=$1 order by serial limit 20", [o]),
    q(o, "select id, ref, title, visit_state, priority from work_orders where owner_id=$1 order by created_at desc limit 20", [o]),
    q(o, "select id, quote_no, title, total_fils, status from crm_quotes where owner_id=$1 order by created_at desc limit 20", [o]),
    q(o, "select id, contract_no, title, coverage_type, end_date, status from crm_contracts where owner_id=$1 order by end_date asc limit 20", [o]),
    q(o, "select id, invoice_no, total_fils, paid_fils, due_date, status from customer_invoices where owner_id=$1 order by created_at desc limit 20", [o]),
  ]);

  return (
    <section>
      <h1 style={{ marginTop: 0, fontSize: 26 }}>Customer Portal</h1>
      <p style={{ color: "var(--muted)", marginTop: -6, marginBottom: 18 }}>
        Live fleet status, active service requests, quotations, AMC coverage, and invoices.
      </p>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Active Fleet ({machines.rows.length})</h2>
        {machines.rows.length === 0 ? <p style={{ color: "var(--muted)" }}>No machines registered.</p> : (
          <div className="cmd-list">{machines.rows.map((m) => (
            <div key={String(m.id)} className="cmd-row">
              <span><strong>{String(m.serial)}</strong> · {String(m.make)} {String(m.model)}</span>
              <span className="badge-pill">{String(m.status)}</span>
            </div>
          ))}</div>
        )}
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Service Requests ({jobs.rows.length})</h2>
        {jobs.rows.length === 0 ? <p style={{ color: "var(--muted)" }}>No service requests.</p> : (
          <div className="cmd-list">{jobs.rows.map((j) => (
            <div key={String(j.id)} className="cmd-row">
              <span><strong>{String(j.ref)}</strong> · {String(j.title)}</span>
              <span className="badge-pill">{String(j.visit_state)}</span>
            </div>
          ))}</div>
        )}
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Quotations ({quotes.rows.length})</h2>
        {quotes.rows.length === 0 ? <p style={{ color: "var(--muted)" }}>No quotations.</p> : (
          <div className="cmd-list">{quotes.rows.map((qt) => (
            <div key={String(qt.id)} className="cmd-row">
              <span><strong>{String(qt.quote_no)}</strong> · {String(qt.title)} — {moneyAed(Number(qt.total_fils ?? 0))}</span>
              <span className="badge-pill">{String(qt.status)}</span>
            </div>
          ))}</div>
        )}
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>AMC Contracts ({contracts.rows.length})</h2>
        {contracts.rows.length === 0 ? <p style={{ color: "var(--muted)" }}>No active AMC contracts.</p> : (
          <div className="cmd-list">{contracts.rows.map((ct) => (
            <div key={String(ct.id)} className="cmd-row">
              <span><strong>{String(ct.contract_no)}</strong> · {String(ct.title)} ({String(ct.coverage_type)}) · Ends {String(ct.end_date)}</span>
              <span className="badge-pill">{String(ct.status)}</span>
            </div>
          ))}</div>
        )}
      </div>
      <div className="card">
        <h2>Invoices ({invoices.rows.length})</h2>
        {invoices.rows.length === 0 ? <p style={{ color: "var(--muted)" }}>No invoices issued yet.</p> : (
          <div className="cmd-list">{invoices.rows.map((i) => (
            <div key={String(i.id)} className="cmd-row">
              <span><strong>{String(i.invoice_no)}</strong> · Due {String(i.due_date)} · Total {moneyAed(Number(i.total_fils ?? 0))} (Paid {moneyAed(Number(i.paid_fils ?? 0))})</span>
              <span className="badge-pill">{String(i.status)}</span>
            </div>
          ))}</div>
        )}
      </div>
    </section>
  );
}
