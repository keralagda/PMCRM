"use client";
import { useEffect, useState } from "react";

type Approval = {
  id: string;
  kind: string;
  entity_id: string;
  entity_ref: string | null;
  requested_by: string;
  requested_by_name: string | null;
  amount_fils: number;
  status: string;
  reason: string | null;
  history: unknown[];
};

const TABS = ["All", "Purchase Orders", "Subcontract Engagements", "Expenses", "Overtime", "Staff Referrals", "Reward Settlements", "High-Risk Config Changes"];

export default function Approvals() {
  const [rows, setRows] = useState<Approval[]>([]);
  const [float, setFloat] = useState<{
    pendingExpenses: Record<string, unknown>[];
    pendingOvertime: Record<string, unknown>[];
    pendingReferrals: Record<string, unknown>[];
    pendingLeaves: Record<string, unknown>[];
    rewards: Record<string, unknown>[];
    qualifiedReferrals: Record<string, unknown>[];
    pendingCorrections: Record<string, unknown>[];
  } | null>(null);
  const [tab, setTab] = useState("All");
  const [sel, setSel] = useState<Approval | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const r = await fetch("/api/admin/approvals");
    const b = await r.json();
    if (b.error) return setErr(b.error);
    setRows(b.approvals);
    setFloat({
      pendingExpenses: b.pendingExpenses,
      pendingOvertime: b.pendingOvertime,
      pendingReferrals: b.pendingReferrals,
      pendingLeaves: b.pendingLeaves ?? [],
      rewards: b.rewards ?? [],
      qualifiedReferrals: b.qualifiedReferrals ?? [],
      pendingCorrections: b.pendingCorrections ?? [],
    });
  }
  useEffect(() => { load(); }, []);

  async function decide(action: "approve" | "reject", override = false) {
    if (!sel) return;
    const r = await fetch("/api/admin/approvals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sel.id, action, reason, override }),
    });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr("");
    setMsg(`${action}d${override ? " with audited override" : ""}.`);
    setSel(null);
    setReason("");
    load();
  }

  async function rewardAction(id: unknown, action: "approve" | "settle" | "reverse", extra: Record<string, unknown> = {}) {
    const r = await fetch("/api/admin/referral-rewards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, action, ...extra }),
    });
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr("");
    setMsg(`Reward ${action === "approve" ? "approved" : action === "settle" ? "settled" : "reversed"}.`);
    load();
  }

  const shown = rows.filter((r) => tab === "All" || r.kind === tab);

  return (
    <section className="cc-page">
      <h1 style={{ marginTop: 0 }}>Approvals Inbox</h1>
      <div className="cc-kpi-grid-4">
        <div className="cc-kpi-card"><span className="cc-kpi-label">Pending Expenses</span><strong className="cc-kpi-value">{float?.pendingExpenses.length ?? 0}</strong></div>
        <div className="cc-kpi-card"><span className="cc-kpi-label">Overtime Submitted</span><strong className="cc-kpi-value">{float?.pendingOvertime.length ?? 0}</strong></div>
        <div className="cc-kpi-card"><span className="cc-kpi-label">Leave Pending</span><strong className="cc-kpi-value">{float?.pendingLeaves.length ?? 0}</strong></div>
        <div className="cc-kpi-card"><span className="cc-kpi-label">Referrals Submitted</span><strong className="cc-kpi-value">{float?.pendingReferrals.length ?? 0}</strong></div>
      </div>

      {err && <p role="alert" className="msg-err">{err}</p>}
      {msg && <p className="msg-ok">{msg}</p>}

      <div className="cc-panel" style={{ marginBottom: 16 }}>
        <div className="cc-panel-head"><h2>Approval Queue</h2></div>
        <div className="cc-tabs">
          {TABS.map((t) => (
            <button key={t} type="button" className="cc-tab" onClick={() => setTab(t)} aria-pressed={tab === t}>
              {t}
            </button>
          ))}
        </div>
        <div className="cc-list">
          {shown.length === 0 && <p className="cc-empty">No approvals in this tab.</p>}
          {shown.map((a) => (
            <div key={a.id} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div className="cc-row-main">
                <strong>{a.kind}</strong> · <span className="mono-cell">{a.entity_ref ?? a.entity_id}</span> · {a.requested_by_name ?? a.requested_by.slice(0, 8)} · <span className="mono-cell">{(a.amount_fils / 100).toFixed(2)} AED</span> · <span className="pill pill-blue">{a.status}</span>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSel(a); setReason(""); }}>Review</button>
            </div>
          ))}
        </div>
      </div>

      <div className="cc-panel" style={{ marginBottom: 16 }}>
        <div className="cc-panel-head"><h2>Leave Requests (Pending)</h2></div>
        <div className="cc-list">
          {(float?.pendingLeaves ?? []).length === 0 && <p className="cc-empty">None.</p>}
          {(float?.pendingLeaves ?? []).map((l) => (
            <div key={String(l.id)} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div><strong>{String(l.label ?? "Staff")}</strong> · {String(l.from_date)} → {String(l.to_date)} · {String(l.reason)}</div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={async () => { const r = await fetch("/api/admin/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: l.id, action: "approve" }) }); if (r.ok) { setMsg("Leave approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/leave", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: l.id, action: "reject", reason }) }); if (r.ok) { setMsg("Leave rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="cc-panel" style={{ marginBottom: 16 }}>
        <div className="cc-panel-head"><h2>Overtime &amp; Attendance Corrections</h2></div>
        <div className="cc-list">
          {(float?.pendingOvertime ?? []).length === 0 && (float?.pendingCorrections ?? []).length === 0 && <p className="cc-empty">No pending overtime or attendance corrections.</p>}
          {(float?.pendingOvertime ?? []).map((o) => (
            <div key={String(o.id)} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div><span className="pill pill-amber">Overtime</span> <strong>{String(o.label ?? "")}</strong> · {String(o.justification ?? "")}</div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={async () => { const r = await fetch("/api/admin/overtime", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, action: "approve" }) }); if (r.ok) { setMsg("Overtime approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/overtime", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, action: "reject", reason }) }); if (r.ok) { setMsg("Overtime rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
              </div>
            </div>
          ))}
          {(float?.pendingCorrections ?? []).map((c) => (
            <div key={String(c.id)} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div><span className="pill pill-blue">Correction</span> <strong>{String(c.staff_name ?? "Staff")}</strong> · {String(c.punch_kind ?? "—")} · {String(c.reason)}</div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={async () => { const r = await fetch("/api/admin/attendance-corrections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id, action: "approve" }) }); if (r.ok) { setMsg("Correction approved."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Approve</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={async () => { const reason = prompt("Rejection reason (required):") ?? ""; if (!reason.trim()) return; const r = await fetch("/api/admin/attendance-corrections", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id, action: "reject", reason }) }); if (r.ok) { setMsg("Correction rejected."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); } }}>Reject</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="cc-panel">
        <div className="cc-panel-head"><h2>Referral Rewards</h2></div>
        <div className="cc-list">
          {(float?.qualifiedReferrals ?? []).map((q) => (
            <div key={String(q.id)} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <div><span className="pill pill-green">Qualified</span> <strong>{String(q.company_name)}</strong> · referred by {String(q.staff_name)} · {String(q.threshold_progress_percent)}%</div>
              <button type="button" className="btn btn-primary btn-sm" onClick={async () => {
                const amt = prompt("Reward amount in AED (e.g. 500):") ?? "";
                const n = Number(amt);
                if (!Number.isFinite(n) || n <= 0) return;
                const r = await fetch("/api/admin/referral-rewards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "create", referralId: q.id, amountFils: Math.round(n * 100) }) });
                if (r.ok) { setMsg("Reward created."); load(); } else { const b = await r.json(); setErr(b.error ?? "Failed."); }
              }}>Create Reward</button>
            </div>
          ))}
          {(float?.rewards ?? []).map((rw) => {
            const st = String(rw.status);
            return (
              <div key={String(rw.id)} className="cc-row" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <strong>{String(rw.staff_name ?? "Staff")}</strong> · {String(rw.referral_company ?? "—")} · <span className="mono-cell">{(Number(rw.amount_fils ?? 0) / 100).toFixed(2)} AED</span> · <span className="pill pill-blue">{st}</span>
                </div>
                <div className="btn-row">
                  {st === "Pending" && <button type="button" className="btn btn-primary btn-sm" onClick={() => rewardAction(rw.id, "approve")}>Approve</button>}
                  {st === "Approved" && <button type="button" className="btn btn-sm" onClick={() => { const ref = prompt("Settlement reference (optional):") ?? ""; rewardAction(rw.id, "settle", { settlementRef: ref }); }}>Settle</button>}
                  {(st === "Approved" || st === "Paid") && <button type="button" className="btn btn-danger btn-sm" onClick={() => { const reason = prompt("Reversal reason (required):") ?? ""; if (!reason.trim()) return; rewardAction(rw.id, "reverse", { reason }); }}>Reverse</button>}
                </div>
              </div>
            );
          })}
          {(float?.qualifiedReferrals ?? []).length === 0 && (float?.rewards ?? []).length === 0 && <p className="cc-empty">No referral rewards waiting.</p>}
        </div>
      </div>

      {sel && (
        <div role="dialog" aria-label="Decision" className="admin-search-overlay" style={{ justifyContent: "flex-end", padding: 0, alignItems: "stretch" }} onClick={() => setSel(null)}>
          <div className="admin-search-modal" style={{ width: "min(460px, 100vw)", borderRadius: 0, borderLeft: "2px solid #2563eb", height: "100%", overflow: "auto" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Decision: {sel.kind}</h3>
            <p>Entity: <strong className="mono-cell">{sel.entity_ref ?? sel.entity_id}</strong></p>
            <p>Requested by: {sel.requested_by_name ?? sel.requested_by}</p>
            <p>Amount: <strong className="mono-cell">{(sel.amount_fils / 100).toFixed(2)} AED</strong></p>
            <p>History entries: {sel.history.length}</p>
            <label className="field" style={{ marginBottom: 14 }}>
              Reason (required for reject)
              <input value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className="btn-row">
              <button type="button" className="btn btn-primary" onClick={() => decide("approve")}>Approve</button>
              <button type="button" className="btn" onClick={() => decide("approve", true)} title="For your own item. Written to the audit log.">Approve (override)</button>
              <button type="button" className="btn btn-danger" onClick={() => decide("reject")}>Reject</button>
              <button type="button" className="btn" onClick={() => setSel(null)}>Close</button>
            </div>
            <p style={{ fontSize: 12, color: "#8fa9c4", marginTop: 14 }}>
              Anti-self-approval enforced: explicit override is required and recorded in the immutable audit log.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
