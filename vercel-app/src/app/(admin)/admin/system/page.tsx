"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";

type Audit = { id: string; entity: string; entity_id: string; action: string; actor: string; at: string; reason: string | null; previous_state: unknown; new_state: unknown };

export default function SystemPage() {
  const [tab, setTab] = useState("quality");
  const [audit, setAudit] = useState<Audit[]>([]);
  const [quality, setQuality] = useState<Record<string, number> | null>(null);
  const [onboarding, setOnboarding] = useState<{ step: string; done: boolean }[]>([]);
  const [floatErr, setFloatErr] = useState(""); const [msg, setMsg] = useState("");
  const [entity, setEntity] = useState(""); const [action, setAction] = useState("");
  async function loadAudit() { const r = await fetch(`/api/admin/system?view=audit&entity=${encodeURIComponent(entity)}&action=${encodeURIComponent(action)}`); const b = await r.json(); if (!b.error) setAudit(b.audit); }
  async function loadAll() {
    const [a, ql, on] = await Promise.all([
      fetch("/api/admin/system?view=audit").then((r) => r.json()),
      fetch("/api/admin/system?view=quality").then((r) => r.json()),
      fetch("/api/admin/system?view=onboarding").then((r) => r.json()),
    ]);
    if (a.error || ql.error || on.error) return setFloatErr(a.error ?? ql.error ?? on.error);
    setAudit(a.audit); setQuality(ql.quality); setOnboarding(on.onboarding);
  }
  useEffect(() => { loadAll(); }, []);
  async function complete(step: string, done: boolean) {
    const r = await fetch("/api/admin/system", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "complete_step", step, done }) });
    const b = await r.json(); if (!r.ok) return setFloatErr(b.error ?? "Failed.");
    setMsg(done ? `${step} marked done.` : `${step} reopened.`); setFloatErr(""); loadAll();
  }
  return (
    <section>
      <h1>Data Quality, Audit & Onboarding</h1>
      <p style={{ display: "flex", gap: 6 }}>
        <button type="button" onClick={() => setTab("quality")} aria-pressed={tab === "quality"}>Data Quality</button>
        <button type="button" onClick={() => setTab("audit")} aria-pressed={tab === "audit"}>Audit Log Explorer</button>
        <button type="button" onClick={() => setTab("onboarding")} aria-pressed={tab === "onboarding"}>Onboarding Checklist</button>
      </p>
      {floatErr && <p role="alert">{floatErr}</p>}{msg && <p>{msg}</p>}
      {tab === "quality" && quality && (
        <div>
          {Object.entries(quality).map(([k, v]) => <p key={k}>{k}: <strong>{v}</strong></p>)}
          <button type="button" onClick={async () => { const r = await fetch("/api/admin/system", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "run_quality_scan" }) }); setMsg(r.ok ? "Scan saved." : "Scan failed."); }}>Run Quality Scan</button>
        </div>
      )}
      {tab === "audit" && (
        <div>
          <p><input placeholder="entity" value={entity} onChange={(e) => setEntity(e.target.value)} /> <input placeholder="action" value={action} onChange={(e) => setAction(e.target.value)} /> <button type="button" onClick={loadAudit}>Filter</button> <a href="/api/admin/system?view=audit&format=csv">Export CSV</a></p>
          {audit.map((a) => (
            <details key={a.id} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
              <summary>{a.entity}.{a.action} · {a.actor.slice(0, 8)} · {timeDubai(a.at)}</summary>
              <pre style={{ fontSize: 11 }}>{JSON.stringify({ before: a.previous_state, after: a.new_state, reason: a.reason }, null, 2)}</pre>
            </details>
          ))}
        </div>
      )}
      {tab === "onboarding" && (
        <div>
          <p>Setup progress: {onboarding.filter((o) => o.done).length}/{onboarding.length}</p>
          {onboarding.map((o) => <p key={o.step}><label><input type="checkbox" checked={o.done} onChange={(e) => complete(o.step, e.target.checked)} /> {o.step}</label></p>)}
        </div>
      )}
    </section>
  );
}
