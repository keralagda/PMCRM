"use client";
import { useEffect, useState } from "react";

type Approval = { id: string; kind: string; entity_id: string; entity_ref: string | null; requested_by: string; requested_by_name: string | null; amount_fils: number; status: string; reason: string | null; history: unknown[] };

const TABS = ["All", "Purchase Orders", "Subcontract Engagements", "Expenses", "Overtime", "Staff Referrals", "Reward Settlements", "High-Risk Config Changes"];

export default function Approvals() {
  const [rows, setRows] = useState<Approval[]>([]);
  const [float, setFloat] = useState<{ pendingExpenses: Record<string, unknown>[]; pendingOvertime: Record<string, unknown>[]; pendingReferrals: Record<string, unknown>[]; pendingLeaves: Record<string, unknown>[]; rewards: Record<string, unknown>[]; qualifiedReferrals: Record<string, unknown>[]; pendingCorrections: Record<string, unknown>[] } | null>(null);
  const [tab, setTab] = useState("All");
  const [sel, setSel] = useState<Approval | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const r = await fetch("/api/admin/approvals"); const b = await r.json();
    if (b.error) return setErr(b.error);
    setRows(b.approvals); setFloat({ pendingExpenses: b.pendingExpenses, pendingOvertime: b.pendingOvertime, pendingReferrals: b.pendingReferrals, pendingLeaves: b.pendingLeaves ?? [], rewards: b.rewards ?? [], qualifiedReferrals: b.qualifiedReferrals ?? [], pendingCorrections: b.pendingCorrections ?? [] });
  }
  useEffect(() => { load(); }, []);

  async function decide(action: "approve" | "reject", override = false) {
    if (!sel) return;
    const r = await fetch("/api/admin/approvals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sel.id, action, reason, override }) });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(`${action}d${override ? " with audited override" : ""}.`); setSel(null); setReason(""); load();
  }

  async function rewardAction(id: unknown, action: "approve" | "settle" | "reverse", extra: Record<string, unknown> = {}) {
    const r = await fetch("/api/admin/referral-rewards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, ...extra }) });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(`Reward ${action === "approve" ? "approved" : action === "settle" ? "settled" : "reversed"}.`); load();
  }

  const shown = rows.filter((r) => tab === "All" || r.kind === tab);
  return (
    <section>
      <h1>Approvals Inbox</h1>
      <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {TABS.map((t) => <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t} style={{ minHeight: 44 }}>{t}</button>)}
      </p>
      {err && <p role="alert">{err}</p>}
      {msg && <p>{msg}</p>}
      {shown.length === 0 && <p>No approvals in this tab.</p>}
      {shown.map((a) => (
        <p key={a.id} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{a.kind}</strong> · {a.entity_ref ?? a.entity_id} · {a.requested_by_name ?? a.requested_by.slice(0, 8)} · {a.amount_fils} fils · <strong>{a.status}</strong>{" "}
          <button type="button" onClick={() => { setSel(a); setReason(""); }} style={{ minHeight: 36 }}>Review</button>
        </p>
      ))}
      <h2>Field Requests Waiting</h2>
      <p>Expenses submitted: {float?.pendingExpenses.length ?? 0} · Overtime submitted: {float?.pendingOvertime.length ?? 0} · Referrals submitted: {float?.pendingReferrals.length ?? 0} · Leave pending: {float?.pendingLeaves.length ?? 0}</p>
      <h3>Leave Requests (Pending)</h3>
      {(float?.pendingLeaves ?? []).length === 0 && <p>None.</p>}
      {(float?.pendingLeaves ?? []).map((l) => (
        <p key={String(l.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{String(l.label ?? "Staff")}</strong> · {String(l.from_date)} → {String(l.to_date)} · {String(l.reason)}
          <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={async () => { const r = await fetch("/api/admin/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: l.id, action: "approve" }) }); if (r.ok) { setMsg("Leave approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
          <button type="button" style={{ minHeight: 36, marginLeft: 4 }} onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: l.id, action: "reject", reason }) }); if (r.ok) { setMsg("Leave rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
        </p>
      ))}
      <h3>Overtime Requests (Submitted)</h3>
      {(float?.pendingOvertime ?? []).length === 0 && <p>None.</p>}
      {(float?.pendingOvertime ?? []).map((o) => (
        <p key={String(o.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{String(o.label ?? "")}</strong> · {String(o.justification ?? "")}
          <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={async () => { const r = await fetch("/api/admin/overtime", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, action: "approve" }) }); if (r.ok) { setMsg("Overtime approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
          <button type="button" style={{ minHeight: 36, marginLeft: 4 }} onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/overtime", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, action: "reject", reason }) }); if (r.ok) { setMsg("Overtime rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
        </p>
      ))}
      <h3>Attendance Corrections (Pending)</h3>
      {(float?.pendingCorrections ?? []).length === 0 && <p>None.</p>}
      {(float?.pendingCorrections ?? []).map((c) => (
        <p key={String(c.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{String(c.staff_name ?? "Staff")}</strong> · {String(c.punch_kind ?? "—")} {c.punch_at ? `@ ${String(c.punch_at)}` : ""} · {String(c.reason)}
          <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={async () => { const r = await fetch("/api/admin/attendance-corrections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id, action: "approve" }) }); if (r.ok) { setMsg("Correction approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
          <button type="button" style={{ minHeight: 36, marginLeft: 4 }} onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/attendance-corrections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id, action: "reject", reason }) }); if (r.ok) { setMsg("Correction rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
        </p>
      ))}
      <h3>Threshold Qualified Referrals (Create Reward)</h3>
      {(float?.qualifiedReferrals ?? []).length === 0 && <p>None.</p>}
      {(float?.qualifiedReferrals ?? []).map((q) => (
        <p key={String(q.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{String(q.company_name)}</strong> · referred by {String(q.staff_name)} · progress {String(q.threshold_progress_percent)}%
          <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={async () => {
            const amt = prompt("Reward amount in AED (e.g. 500):") ?? "";
            const n = Number(amt);
            if (!Number.isFinite(n) || n <= 0) return;
            const r = await fetch("/api/admin/referral-rewards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create", referralId: q.id, amountFils: Math.round(n * 100) }) });
            if (r.ok) { setMsg("Reward created."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); }
          }}>Create Reward</button>
        </p>
      ))}
      <h3>Referral Rewards</h3>
      {(float?.rewards ?? []).length === 0 && <p>None.</p>}
      {(float?.rewards ?? []).map((rw) => {
        const st = String(rw.status);
        return (
          <p key={String(rw.id)} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
            <strong>{String(rw.staff_name ?? "Staff")}</strong> · {String(rw.referral_company ?? "—")} · {(Number(rw.amount_fils ?? 0) / 100).toFixed(2)} AED · <strong>{st}</strong>
            {rw.settlement_ref ? ` · ref ${String(rw.settlement_ref)}` : ""}
            {rw.decision_reason ? ` · ${String(rw.decision_reason)}` : ""}
            {rw.reversal_reason ? ` · reason ${String(rw.reversal_reason)}` : ""}
            {st === "Pending" && <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={() => rewardAction(rw.id, "approve")}>Approve</button>}
            {st === "Approved" && <button type="button" style={{ minHeight: 36, marginLeft: 8 }} onClick={() => { const ref = prompt("Settlement reference (optional):") ?? ""; rewardAction(rw.id, "settle", { settlementRef: ref }); }}>Settle</button>}
            {(st === "Approved" || st === "Paid") && <button type="button" style={{ minHeight: 36, marginLeft: 4 }} onClick={() => { const reason = prompt("Reversal reason (required):") ?? ""; if (!reason.trim()) return; rewardAction(rw.id, "reverse", { reason }); }}>Reverse</button>}
          </p>
        );
      })}
      {sel && (
        <div role="dialog" aria-label="Decision" style={{ position: "fixed", right: 0, top: 0, bottom: 0, width: "min(460px, 100vw)", background: "#fff", borderLeft: "2px solid #2563EB", padding: 16, overflow: "auto" }}>
          <h3>Decision: {sel.kind}</h3>
          <p>Entity: {sel.entity_ref ?? sel.entity_id}</p>
          <p>Requested by: {sel.requested_by_name ?? sel.requested_by}</p>
          <p>Amount: {sel.amount_fils} fils</p>
          <p>History entries: {sel.history.length}</p>
          <label style={{ display: "block" }}>Reason (required for reject)
            <input value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: "100%" }} />
          </label>
          <p style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => decide("approve")} style={{ minHeight: 44 }}>Approve</button>
            <button type="button" onClick={() => decide("approve", true)} style={{ minHeight: 44 }} title="For your own item. Written to the audit log.">Approve (audited override)</button>
            <button type="button" onClick={() => decide("reject")} style={{ minHeight: 44 }}>Reject</button>
            <button type="button" onClick={() => setSel(null)} style={{ minHeight: 44 }}>Close</button>
          </p>
          <p style={{ fontSize: 12 }}>You cannot approve your own item without the explicit override. The override is audited. Purchase Order decisions also update the PO status.</p>
        </div>
      )}
    </section>
  );
}
