"use client";
import { useEffect, useState } from "react";

export default function OpsSettings() {
  const [d, setD] = useState<Record<string, unknown> | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/admin/operations").then((r) => r.json()).then((b) => { if (b.error) setErr(b.error); else setD(b); }); }, []);
  async function save(key: string, value: string) {
    const r = await fetch("/api/admin/operations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "save_policy", key, value }) });
    const b = await r.json(); setMsg(r.ok ? (b.note ?? "Saved.") : (b.error ?? "Failed."));
  }
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const p = d.policies as Record<string, unknown>;
  return (
    <section>
      <h1>Procurement & Maintenance Policies</h1>
      {msg && <p>{msg}</p>}
      <h2>PO Rules (4 types)</h2>
      {Array.isArray(p.poTypes) && (p.poTypes as string[]).map((t) => <p key={t}>{t}</p>)}
      <h2>Reminder Schedule</h2>
      <p>{Array.isArray(p.reminderDays) ? (p.reminderDays as number[]).join(" / ") + " days before due" : ""}</p>
      <h2>Warehouses</h2><p>{String(p.warehouse)}</p>
      <h2>Approved Subcontractors</h2><p>{Array.isArray(p.subcontractors) && (p.subcontractors as string[]).length ? (p.subcontractors as string[]).join(", ") : "Not Configured"}</p>
      <h2>Supplier Scorecards</h2><p>{String(p.supplierScorecards)}</p>
      <p><button type="button" onClick={() => save("reminderDays", "30/15/7")}>Save Reminder Policy</button></p>
      <h2>Maintenance Kits</h2>
      {(d.kits as Record<string, unknown>[]).map((k, i) => <p key={i}>{String(k.name)} · {String(k.interval_hours)}h · v{String(k.version)}</p>)}
      <p>Service plans: {String(d.servicePlanCount)}</p>
    </section>
  );
}
