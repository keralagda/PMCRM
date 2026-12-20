"use client";
import { useEffect, useState } from "react";

type Svc = { id?: string; service_key: string; enabled: boolean; cap_level: string; prompt_version: number; cost_cap_fils: number };
const CATALOG = ["Job Intake", "Voice-to-Work-Log", "Vision Defect Analysis", "Nameplate OCR", "Proposal Studio", "Management Briefings"];
const CAPS = ["Assist", "Recommend", "Prepare", "Execute"];

export default function AiCenter() {
  const [services, setServices] = useState<Svc[]>([]); const [invocations, setInvocations] = useState<Record<string, unknown>[]>([]);
  const [floatErr, setFloatErr] = useState(""); const [msg, setMsg] = useState("");
  async function load() { const r = await fetch("/api/admin/ai"); const b = await r.json(); if (b.error) return setFloatErr(b.error); setServices(b.services); setInvocations(b.invocations); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setFloatErr(b.error ?? "Failed.");
    setFloatErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>AI Control Center</h1>
      <p style={{ fontSize: 12 }}>AI is off by default. Hard blocks: AI cannot approve payouts, clear safety holds, or close jobs. Every AI output needs a human save.</p>
      {floatErr && <p role="alert">{floatErr}</p>}{msg && <p>{msg}</p>}
      <p><button type="button" onClick={() => post({ op: "seed_services" }, "Service list loaded (all off).")}>Load Service Catalog</button></p>
      {CATALOG.map((c) => {
        const s = services.find((x) => x.service_key === c);
        return (
          <p key={c}>
            <strong>{c}</strong> · {s ? (s.enabled ? "Enabled" : "Disabled") : "Not configured"}
            {" "}<button type="button" onClick={() => post({ op: "toggle", serviceKey: c, enabled: !(s?.enabled ?? false) }, `${c} ${s?.enabled ? "disabled" : "enabled"}.`)}>{s?.enabled ? "Disable" : "Enable"}</button>
            {" "}<select defaultValue={s?.cap_level ?? "Assist"} onChange={(e) => post({ op: "set_cap", serviceKey: c, capLevel: e.target.value }, "Cap saved.")}>{CAPS.map((x) => <option key={x}>{x}</option>)}</select>
          </p>
        );
      })}
      <h2>Prompt Library & Execution Caps</h2>
      <p>Prompt versions are stored per service (prompt_version). Cap levels: Assist, Recommend, Prepare, Execute.</p>
      <p><button type="button" onClick={() => post({ op: "blocked_action_probe", action: "approve_payout" }, "Probe")}>Test block: AI approves payout</button></p>
      <h2>AI Governance & Audit</h2>
      {invocations.length === 0 ? <p>No AI invocations logged.</p> : invocations.map((i, idx) => <p key={idx} style={{ fontFamily: "monospace", fontSize: 12 }}>{String(i.service_key)} · {String(i.model_version)} · {String(i.latency_ms)}ms · {String(i.token_cost_fils)} fils</p>)}
    </section>
  );
}
