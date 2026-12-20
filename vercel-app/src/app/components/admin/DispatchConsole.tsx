"use client";
import { useEffect, useState } from "react";
import { moneyAed, timeDubai } from "@/lib/format";

export default function DispatchConsole() {
  const [tab, setTab] = useState<"dispatch" | "escalations" | "rentals" | "qms">("dispatch");
  const [d, setD] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [qmsForm, setQmsForm] = useState({ kind: "NCR", title: "", severity: "normal", rootCause: "", correctiveAction: "" });
  const [rentForm, setRentForm] = useState({ startDate: "", endDate: "", billingCycle: "Monthly", rateAed: "", depositAed: "", notes: "" });

  async function load() {
    const r = await fetch("/api/admin/dispatch");
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Load failed.");
    setD(b);
  }
  useEffect(() => { load(); }, []);

  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/dispatch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json();
    if (!r.ok) { setErr(b.error ?? "Failed."); return false; }
    setErr(""); setMsg(ok); load(); return true;
  }

  const jobs = (d?.jobs ?? []) as Record<string, unknown>[];
  const staff = (d?.staff ?? []) as Record<string, unknown>[];
  const escalations = (d?.escalations ?? []) as Record<string, unknown>[];
  const rentals = (d?.rentals ?? []) as Record<string, unknown>[];
  const qms = (d?.qms ?? []) as Record<string, unknown>[];

  return (
    <section className="console">
      <div className="module-head">
        <h1>Field Dispatch, Escalations, Rentals &amp; QMS</h1>
        <p className="module-sub">Assign technicians, approve/resolve third-party expert escalations, manage fleet rentals, and track NCR/CAPA/HSE records.</p>
      </div>
      {err && <p role="alert" className="msg-err">{err}</p>}
      {msg && <p className="msg-ok">{msg}</p>}

      <div className="console-tabs">
        <button type="button" className="console-tab" aria-selected={tab === "dispatch"} onClick={() => setTab("dispatch")}>Dispatch Board ({jobs.length})</button>
        <button type="button" className="console-tab" aria-selected={tab === "escalations"} onClick={() => setTab("escalations")}>Expert Escalations ({escalations.length})</button>
        <button type="button" className="console-tab" aria-selected={tab === "rentals"} onClick={() => setTab("rentals")}>Rental Fleet ({rentals.length})</button>
        <button type="button" className="console-tab" aria-selected={tab === "qms"} onClick={() => setTab("qms")}>QMS / Safety HSE ({qms.length})</button>
      </div>

      {tab === "dispatch" && (
        <div className="console-table-wrap">
          <table className="data-table">
            <thead><tr><th>Job Card</th><th>Title</th><th>Customer / Machine</th><th>Priority</th><th>State</th><th>Assigned</th><th>Reassign</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={String(j.id)}>
                  <td className="mono">{String(j.ref)}</td>
                  <td className="col-wrap">{String(j.title)}</td>
                  <td className="col-wrap">{String(j.customer_name ?? "—")}<br /><span style={{ color: "#8fa9c4", fontSize: 11.5 }}>{String(j.machine_serial ?? "")} {String(j.machine_model ?? "")}</span></td>
                  <td><span className={j.priority === "emergency" ? "pill pill-red" : "pill pill-gray"}>{String(j.priority)}</span></td>
                  <td><span className="pill pill-blue">{String(j.visit_state)}</span></td>
                  <td>{String(j.assigned_staff ?? "Unassigned")}</td>
                  <td>
                    <select className="inline-input" style={{ width: 150 }} defaultValue="" onChange={(e) => { if (e.target.value) post({ op: "assign_staff", workOrderId: j.id, staffId: e.target.value }, "Technician assigned."); }}>
                      <option value="">Assign…</option>
                      {staff.map((s) => <option key={String(s.id)} value={String(s.id)}>{String(s.name)}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "escalations" && (
        <div className="console-table-wrap">
          <table className="data-table">
            <thead><tr><th>Job Card</th><th>Blocker Category</th><th>Urgency</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>
              {escalations.length === 0 ? <tr><td colSpan={6} style={{ textAlign: "center", color: "#8fa9c4" }}>No escalations logged.</td></tr> : escalations.map((e) => (
                <tr key={String(e.id)}>
                  <td className="mono">{String(e.job_ref ?? "—")}</td>
                  <td className="col-wrap"><strong>{String(e.blocker_category)}</strong><br /><span style={{ color: "#8fa9c4", fontSize: 11.5 }}>{String(e.job_title ?? "")}</span></td>
                  <td><span className="pill pill-amber">{String(e.urgency ?? "normal")}</span></td>
                  <td><span className="pill pill-blue">{String(e.status)}</span></td>
                  <td className="col-time">{timeDubai(String(e.created_at))}</td>
                  <td>
                    <div className="btn-row">
                      <button type="button" className="btn btn-sm" onClick={() => post({ op: "resolve_escalation", id: e.id, status: "approved" }, "Escalation approved.")}>Approve</button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => post({ op: "resolve_escalation", id: e.id, status: "resolved" }, "Escalation resolved & job resumed.")}>Resolve</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "rentals" && (
        <>
          <div className="console-card">
            <h2>New Rental Agreement (Conditional Module)</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await post({ op: "create_rental", ...rentForm }, "Rental agreement created.")) setRentForm({ startDate: "", endDate: "", billingCycle: "Monthly", rateAed: "", depositAed: "", notes: "" }); }}>
              <label className="field">Start Date *<input required type="date" value={rentForm.startDate} onChange={(e) => setRentForm({ ...rentForm, startDate: e.target.value })} /></label>
              <label className="field">End Date *<input required type="date" value={rentForm.endDate} onChange={(e) => setRentForm({ ...rentForm, endDate: e.target.value })} /></label>
              <label className="field">Billing Cycle<select value={rentForm.billingCycle} onChange={(e) => setRentForm({ ...rentForm, billingCycle: e.target.value })}><option>Daily</option><option>Weekly</option><option>Monthly</option><option>Meter</option></select></label>
              <label className="field">Rate (AED)<input type="number" step="0.01" value={rentForm.rateAed} onChange={(e) => setRentForm({ ...rentForm, rateAed: e.target.value })} /></label>
              <label className="field">Deposit (AED)<input type="number" step="0.01" value={rentForm.depositAed} onChange={(e) => setRentForm({ ...rentForm, depositAed: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Create Rental</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Rental #</th><th>Customer</th><th>Machine</th><th>Period</th><th>Cycle</th><th className="col-num">Rate</th><th>Status</th></tr></thead>
              <tbody>
                {rentals.length === 0 ? <tr><td colSpan={7} style={{ textAlign: "center", color: "#8fa9c4" }}>No active rental agreements.</td></tr> : rentals.map((r) => (
                  <tr key={String(r.id)}>
                    <td className="mono">{String(r.rental_no)}</td>
                    <td>{String(r.customer_name ?? "—")}</td>
                    <td className="mono">{String(r.machine_serial ?? "—")}</td>
                    <td>{String(r.start_date)} → {String(r.end_date)}</td>
                    <td>{String(r.billing_cycle)}</td>
                    <td className="col-num">{moneyAed(Number(r.rate_fils ?? 0))}</td>
                    <td><span className="pill pill-green">{String(r.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "qms" && (
        <>
          <div className="console-card">
            <h2>Log Quality / Safety HSE Record</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await post({ op: "create_qms", ...qmsForm }, "QMS/HSE record logged.")) setQmsForm({ kind: "NCR", title: "", severity: "normal", rootCause: "", correctiveAction: "" }); }}>
              <label className="field">Type<select value={qmsForm.kind} onChange={(e) => setQmsForm({ ...qmsForm, kind: e.target.value })}><option>NCR</option><option>CAPA</option><option>Incident</option><option>Near-Miss</option><option>Permit-to-Work</option></select></label>
              <label className="field">Title *<input required value={qmsForm.title} onChange={(e) => setQmsForm({ ...qmsForm, title: e.target.value })} /></label>
              <label className="field">Severity<select value={qmsForm.severity} onChange={(e) => setQmsForm({ ...qmsForm, severity: e.target.value })}><option>low</option><option>normal</option><option>high</option><option>critical</option></select></label>
              <label className="field">Root Cause<input value={qmsForm.rootCause} onChange={(e) => setQmsForm({ ...qmsForm, rootCause: e.target.value })} /></label>
              <label className="field">Corrective Action<input value={qmsForm.correctiveAction} onChange={(e) => setQmsForm({ ...qmsForm, correctiveAction: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Log Record</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Ref</th><th>Type</th><th>Title</th><th>Severity</th><th>Root Cause</th><th>Status</th></tr></thead>
              <tbody>
                {qms.length === 0 ? <tr><td colSpan={6} style={{ textAlign: "center", color: "#8fa9c4" }}>No QMS/HSE records yet.</td></tr> : qms.map((r) => (
                  <tr key={String(r.id)}>
                    <td className="mono">{String(r.ref)}</td>
                    <td>{String(r.kind)}</td>
                    <td className="col-wrap">{String(r.title)}</td>
                    <td><span className={r.severity === "critical" ? "pill pill-red" : "pill pill-amber"}>{String(r.severity)}</span></td>
                    <td className="col-wrap">{String(r.root_cause ?? "—")}</td>
                    <td><span className="pill pill-blue">{String(r.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
