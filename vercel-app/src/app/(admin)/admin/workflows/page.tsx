"use client";
import { useEffect, useState } from "react";

type W = { id: string; name: string; status: string; triggers: Record<string, unknown>; steps: unknown[] };
const TRIGGERS = ["work_order.created", "visit.arrived", "work_order.submitted", "expense.submitted", "overtime.submitted", "referral.submitted", "approval.decided", "cron.daily"];

export default function Workflows() {
  const [list, setList] = useState<W[]>([]); const [name, setName] = useState(""); const [trigger, setTrigger] = useState(TRIGGERS[0]);
  const [action, setAction] = useState("notify_role"); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  async function load() { const r = await fetch("/api/admin/workflows"); const b = await r.json(); if (b.error) return setErr(b.error); setList(b.workflows); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/workflows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>Workflow Builder</h1>
      <p style={{ fontSize: 12 }}>Guardrails: workflows cannot bypass safety holds, RBAC, or mandatory financial approvals. No auto-approval steps.</p>
      {err && <p role="alert">{err}</p>}{msg && <p>{msg}</p>}
      <p><input placeholder="Workflow name" value={name} onChange={(e) => setName(e.target.value)} /> <select value={trigger} onChange={(e) => setTrigger(e.target.value)}>{TRIGGERS.map((t) => <option key={t}>{t}</option>)}</select> <select value={action} onChange={(e) => setAction(e.target.value)}><option>notify_role</option><option>create_approval</option><option>set_sla_clock</option><option>bypass_rbac</option></select> <button type="button" onClick={() => post({ op: "create", name, triggers: { event: trigger }, steps: [{ action }] }, "Workflow created.")}>Create</button></p>
      {list.map((w) => <p key={w.id}>{w.name} · {String(w.triggers?.event ?? "")} · {w.status} <button type="button" onClick={() => post({ op: "set_status", id: w.id, status: "Active" }, "Activated.")}>Activate</button></p>)}
    </section>
  );
}
