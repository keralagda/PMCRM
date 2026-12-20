"use client";
import { useEffect, useState } from "react";
import { moneyAed } from "@/lib/format";

const REPORTS = [
  { key: "summary", label: "Executive Summary" },
  { key: "crm_pipeline", label: "CRM Pipeline by Stage" },
  { key: "service_sla", label: "Service Work Orders & Priority" },
  { key: "ar_ageing", label: "AR / Invoice Status" },
  { key: "inventory_health", label: "Inventory Stock Health" },
];

export default function ReportsPage() {
  const [type, setType] = useState("summary");
  const [d, setD] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/admin/reports?type=${type}`)
      .then((r) => r.json())
      .then((b) => { if (b.error) setErr(b.error); else { setErr(""); setD(b); } })
      .catch(() => setErr("Load failed."));
  }, [type]);

  const rows = (d?.rows ?? []) as Record<string, unknown>[];
  const m = (d?.metrics ?? {}) as Record<string, number>;

  function downloadCsv() {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `powerline-report-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="console">
      <div className="module-head">
        <h1>BI Reports &amp; Analytics</h1>
        <p className="module-sub">Granular cross-module live reporting from PostgreSQL with one-click CSV export.</p>
      </div>
      {err && <p role="alert" className="msg-err">{err}</p>}
      <div className="console-tabs">
        {REPORTS.map((r) => (
          <button key={r.key} type="button" className="console-tab" aria-selected={type === r.key} onClick={() => setType(r.key)}>
            {r.label}
          </button>
        ))}
        {rows.length > 0 && <button type="button" className="btn btn-primary" onClick={downloadCsv}>Export CSV</button>}
      </div>

      {type === "summary" && (
        <div className="kpi-grid">
          <div className="kpi-card"><span className="kpi-label">Customers</span><strong className="kpi-value">{m.customers ?? 0}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Leads</span><strong className="kpi-value">{m.leads ?? 0}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Open Pipeline</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(m.pipelineValueFils ?? 0)}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Invoiced (AR)</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(m.invoicedFils ?? 0)}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Collected</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(m.collectedFils ?? 0)}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Work Orders</span><strong className="kpi-value">{m.workOrders ?? 0}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Fleet Machines</span><strong className="kpi-value">{m.machines ?? 0}</strong></div>
          <div className="kpi-card"><span className="kpi-label">PO Commitments</span><strong className="kpi-value" style={{ fontSize: 20 }}>{moneyAed(m.poCommitmentsFils ?? 0)}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Open QMS / HSE</span><strong className="kpi-value">{m.openQms ?? 0}</strong></div>
          <div className="kpi-card"><span className="kpi-label">Active Rentals</span><strong className="kpi-value">{m.activeRentals ?? 0}</strong></div>
        </div>
      )}

      {type !== "summary" && (
        <div className="console-table-wrap">
          <table className="data-table">
            <thead>
              <tr>{rows[0] ? Object.keys(rows[0]).map((c) => <th key={c}>{c.replace(/_/g, " ")}</th>) : <th>Result</th>}</tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <tr><td style={{ textAlign: "center", color: "#8fa9c4" }}>No data for this report yet.</td></tr> : rows.map((r, i) => (
                <tr key={i}>{Object.keys(rows[0]).map((c) => <td key={c} className={c.endsWith("_fils") ? "col-num" : undefined}>{c.endsWith("_fils") ? moneyAed(Number(r[c] ?? 0)) : String(r[c] ?? "—")}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
