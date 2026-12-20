"use client";
import { useEffect, useState } from "react";

export default function WorkforceSettings() {
  const [d, setD] = useState<Record<string, unknown> | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/admin/workforce").then((r) => r.json()).then((b) => { if (b.error) setErr(b.error); else setD(b); }); }, []);
  async function save(key: string, value: string) {
    const r = await fetch("/api/admin/workforce", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "save_policy", key, value }) });
    const b = await r.json(); setMsg(r.ok ? "Saved." : (b.error ?? "Failed."));
  }
  if (err) return <p role="alert">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const p = d.policies as Record<string, unknown>;
  return (
    <section>
      <h1>HRMS, Overtime & Referral Policies</h1>
      {msg && <p>{msg}</p>}
      <h2>Shift Templates</h2><p>{Array.isArray(p.shiftTemplates) ? (p.shiftTemplates as string[]).join(", ") : ""}</p>
      <h2>Break & Overtime Rules</h2><p>{String(p.breakRule)}</p><p>{String(p.overtimeRule)}</p>
      <h2>Selfie Attendance Consent & Retention</h2><p>{String(p.selfieConsent)}</p><p>Retention: {String(p.selfieRetentionDays)} days (SELFIE_RETENTION_DAYS env).</p>
      <h2>Versioned Referral Reward Policies</h2>
      {Array.isArray(p.referralPolicies) && (p.referralPolicies as string[]).map((x) => <p key={x}>{x}</p>)}
      <p>{String(p.rewardFormula)}</p><p>{String(p.reversalRule)}</p>
      <p><button type="button" onClick={() => save("referralPolicy", "Cumulative paid-invoice threshold")}>Save Referral Policy</button></p>
      <p>Reward ledger total: {String((d.rewardTotals as Record<string, unknown>)?.total ?? 0)} fils</p>
    </section>
  );
}
