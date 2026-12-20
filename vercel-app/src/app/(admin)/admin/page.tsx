"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { moneyAed, timeDubai } from "@/lib/format";

type Job = {
  id: string;
  ref: string;
  title: string;
  visit_state: string;
  priority: string;
  due_at: string | null;
  customer: string | null;
  machine: string | null;
  step: number;
};

type Data = {
  kpis: {
    activeFleet: number;
    openJobs: number;
    blockedJobs: number;
    emergencyJobs: number;
    activeEscalations: number;
    pendingApprovals: number;
    monthlyRevenueFils: string;
    stockShortages: number;
    pmComplianceNote: string;
  };
  queues: Record<string, Job[]>;
  telemetry: { entity: string; action: string; at: string }[];
};

const QUEUES: [string, string][] = [
  ["NewJobs", "New Jobs"],
  ["Upcoming", "Upcoming"],
  ["InProgress", "In Progress"],
  ["Blocked", "Blocked"],
  ["AwaitingReview", "Awaiting Review"],
  ["Completed", "Completed"],
];

export default function CommandCenter() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("NewJobs");

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((b) => {
        if (b.error) setErr(b.error);
        else setD(b);
      })
      .catch(() => setErr("Load failed."));
  }, []);

  if (err) return <p role="alert" className="msg-err">{err}</p>;
  if (!d) return <p className="cc-note">Loading live operational telemetry…</p>;

  const k = d.kpis;
  const criticalJobs: Job[] = [
    ...(d.queues.Blocked ?? []),
    ...(d.queues.InProgress ?? []),
    ...(d.queues.NewJobs ?? []),
  ].slice(0, 6);

  const totalQueue = QUEUES.reduce((s, [key]) => s + (d.queues[key]?.length ?? 0), 0) || 1;
  const reviewCount = d.queues.AwaitingReview?.length ?? 0;
  const doneCount = d.queues.Completed?.length ?? 0;

  return (
    <section className="cc-page">
      {/* Row 1: 4-Column Executive KPI Strip */}
      <div className="cc-kpi-grid-4">
        <Link href="/admin/machines" className="cc-kpi-card">
          <div className="cc-kpi-head">
            <span className="cc-kpi-label">Active Machinery Fleet</span>
            <span className="cc-kpi-icon cc-icon-blue" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11h2" /><path d="M15 18H9M19 18h2v-4l-3-4h-4" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>
            </span>
          </div>
          <strong className="cc-kpi-value">{k.activeFleet}</strong>
          <span className="cc-kpi-sub">Registered active units in registry</span>
        </Link>

        <Link href="/admin/dispatch" className="cc-kpi-card">
          <div className="cc-kpi-head">
            <span className="cc-kpi-label">Emergency &amp; Breakdown JCs</span>
            <span className="cc-kpi-icon cc-icon-red" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4M12 17h.01" /></svg>
            </span>
          </div>
          <strong className="cc-kpi-value">{k.emergencyJobs}</strong>
          <span className="cc-kpi-sub">{k.blockedJobs} Blocked · {k.activeEscalations} Escalated to Expert</span>
        </Link>

        <Link href="/admin/jobs" className="cc-kpi-card">
          <div className="cc-kpi-head">
            <span className="cc-kpi-label">Open Work Orders</span>
            <span className="cc-kpi-icon cc-icon-green" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><path d="m9 11 3 3L22 4" /></svg>
            </span>
          </div>
          <strong className="cc-kpi-value">{k.openJobs}</strong>
          <div className="cc-progress">
            <span style={{ width: `${Math.min(100, Math.round((doneCount / totalQueue) * 100))}%` }} />
          </div>
          <span className="cc-kpi-sub">{reviewCount} Awaiting Review · {doneCount} Closed</span>
        </Link>

        <Link href="/admin/inventory" className="cc-kpi-card">
          <div className="cc-kpi-head">
            <span className="cc-kpi-label">Stock Shortages &amp; Approvals</span>
            <span className="cc-kpi-icon cc-icon-amber" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /></svg>
            </span>
          </div>
          <strong className="cc-kpi-value">{k.stockShortages}</strong>
          <span className="cc-kpi-sub">{k.pendingApprovals} Pending Approvals · POs: {moneyAed(Number(k.monthlyRevenueFils || 0))}</span>
        </Link>
      </div>

      {/* Row 2: 2-Column Main Bento (Fleet Dispatch Overview + Critical Work Orders) */}
      <div className="cc-bento-2">
        <div className="cc-panel">
          <div className="cc-panel-head">
            <h2>Fleet &amp; Dispatch Overview</h2>
            <Link href="/admin/dispatch" className="cc-panel-link">Open Dispatch →</Link>
          </div>
          <div className="cc-map-stage">
            <div className="cc-map-grid" aria-hidden="true" />
            <div className="cc-map-overlay">
              <span className="pill pill-amber">Live GPS pending field device feeds</span>
              <div className="cc-map-stats">
                <div><strong>{d.queues.NewJobs?.length ?? 0}</strong><span>New</span></div>
                <div><strong>{d.queues.Upcoming?.length ?? 0}</strong><span>En Route</span></div>
                <div><strong>{d.queues.InProgress?.length ?? 0}</strong><span>Working</span></div>
                <div><strong>{d.queues.Blocked?.length ?? 0}</strong><span>Blocked</span></div>
                <div><strong>{reviewCount}</strong><span>Review</span></div>
              </div>
              <p className="cc-map-caption">Dubai Hub operational summary · counts from live PostgreSQL work orders</p>
            </div>
          </div>
        </div>

        <div className="cc-panel">
          <div className="cc-panel-head">
            <h2>Critical Work Orders &amp; Escalations</h2>
            <Link href="/admin/jobs" className="cc-panel-link">View All →</Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Job Card</th>
                  <th>Asset &amp; Customer</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {criticalJobs.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "#8fa9c4" }}>
                      No active work orders found.
                    </td>
                  </tr>
                ) : (
                  criticalJobs.map((j) => (
                    <tr key={j.id}>
                      <td className="mono">{j.ref}</td>
                      <td className="col-wrap">
                        <strong>{j.machine ?? "—"}</strong>
                        <br />
                        <span style={{ color: "#8fa9c4", fontSize: 11.5 }}>{j.customer ?? "—"}</span>
                      </td>
                      <td><span className={priorityPill(j.priority)}>{j.priority}</span></td>
                      <td><span className={statePill(j.visit_state)}>{j.visit_state}</span></td>
                      <td><Link href="/admin/jobs" className="table-link">Open</Link></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: 3-Column Bottom Bento */}
      <div className="cc-bento-3">
        <div className="cc-panel">
          <div className="cc-panel-head">
            <h2>AI Inspection &amp; Diagnostics</h2>
            <Link href="/admin/ai" className="cc-panel-link">Configure</Link>
          </div>
          <p className="cc-panel-body">
            Governed AI Control Center is ready with human-in-the-loop guardrails. Vision AI, Nameplate OCR, and Voice-to-Work-Log stay disabled until gateway credentials are added.
          </p>
          <div className="cc-btn-row">
            <Link href="/admin/ai" className="cmd-btn cmd-btn-primary">AI Control Center</Link>
            <Link href="/admin/studio" className="cmd-btn">No-Code Studio</Link>
          </div>
        </div>

        <div className="cc-panel">
          <div className="cc-panel-head">
            <h2>Inventory &amp; Procurement</h2>
            <Link href="/admin/inventory" className="cc-panel-link">Manage</Link>
          </div>
          <div className="cc-mini-list">
            <div className="cc-mini-item">
              <span>Critical Low Stock Items</span>
              <span className={k.stockShortages > 0 ? "pill pill-amber" : "pill pill-green"}>{k.stockShortages}</span>
            </div>
            <div className="cc-mini-item">
              <span>PO Commitments</span>
              <strong className="mono-cell">{moneyAed(Number(k.monthlyRevenueFils || 0))}</strong>
            </div>
            <div className="cc-mini-item">
              <span>Pending Approvals</span>
              <span className={k.pendingApprovals > 0 ? "pill pill-blue" : "pill pill-gray"}>{k.pendingApprovals}</span>
            </div>
          </div>
          <div className="cc-btn-row" style={{ marginTop: 12 }}>
            <Link href="/admin/inventory" className="cmd-btn">Order Parts</Link>
            <Link href="/admin/approvals" className="cmd-btn">Approvals Inbox</Link>
          </div>
        </div>

        <div className="cc-panel">
          <div className="cc-panel-head">
            <h2>Audit &amp; Dispatch Activity</h2>
            <Link href="/admin/system" className="cc-panel-link">Full Log</Link>
          </div>
          <div className="cc-telemetry-compact">
            {d.telemetry.length === 0 ? (
              <p className="cc-empty">No recent events recorded.</p>
            ) : (
              d.telemetry.slice(0, 5).map((e, i) => (
                <p key={i} className="cc-telemetry-row">
                  <span>{e.entity}.{e.action}</span>
                  <span style={{ color: "#8fa9c4" }}>{timeDubai(e.at)}</span>
                </p>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Operational Queues (Preserved Full Interactive Tabs) */}
      <div className="cc-panel" style={{ marginTop: 18 }}>
        <div className="cc-panel-head">
          <h2>Operational Queues</h2>
          <span className="cc-note" style={{ margin: 0 }}>{k.pmComplianceNote}</span>
        </div>
        <div className="cc-tabs">
          {QUEUES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="cc-tab"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
            >
              {label} ({d.queues[key]?.length ?? 0})
            </button>
          ))}
        </div>
        <div className="cc-list">
          {(d.queues[tab] ?? []).map((j) => (
            <div key={j.id} className="cc-row">
              <div className="cc-row-main">
                <strong className="mono-cell">{j.ref}</strong> · {j.customer ?? "—"} · {j.machine ?? "—"} ·{" "}
                <span className={priorityPill(j.priority)}>{j.priority}</span> · due {timeDubai(j.due_at)} ·{" "}
                <span className={statePill(j.visit_state)}>{j.visit_state}</span>{" "}
                <Link href="/admin/jobs">Open</Link>
              </div>
              <p className="cc-row-sub">Next action: {nextAction(j.visit_state)}</p>
            </div>
          ))}
          {(d.queues[tab] ?? []).length === 0 && <p className="cc-empty">No rows in this queue.</p>}
        </div>
      </div>
    </section>
  );
}

function priorityPill(p: string): string {
  const s = p.toLowerCase();
  if (s === "emergency" || s === "critical") return "pill pill-red";
  if (s === "high") return "pill pill-amber";
  return "pill pill-gray";
}

function statePill(state: string): string {
  if (state === "APPROVED") return "pill pill-green";
  if (state === "BLOCKED" || state === "ESCALATION_REQUESTED") return "pill pill-amber";
  if (state === "RETURNED") return "pill pill-red";
  return "pill pill-blue";
}

function nextAction(state: string): string {
  if (state === "SCHEDULED") return "Dispatch assignee";
  if (state === "ACCEPTED" || state === "TRAVELLING") return "Confirm arrival";
  if (state === "IN_PROGRESS" || state === "PAUSED_WAITING") return "Monitor work";
  if (state === "BLOCKED" || state === "ESCALATION_REQUESTED") return "Resolve escalation";
  if (state === "SUBMITTED_FOR_REVIEW") return "Supervisor review";
  return "Close / archive";
}
