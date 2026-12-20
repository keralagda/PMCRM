"use client";
import { useEffect, useState } from "react";

export default function FinanceSettings() {
  const [coa, setCoa] = useState<Record<string, unknown>[]>([]); const [cc, setCc] = useState<Record<string, unknown>[]>([]);
  const [floatErr, setFloatErr] = useState(""); const [msg, setMsg] = useState("");
  const [code, setCode] = useState(""); const [name, setName] = useState(""); const [type, setType] = useState("Asset");
  const [ccCode, setCcCode] = useState(""); const [ccName, setCcName] = useState(""); const [vat, setVat] = useState("0"); const [rec, setRec] = useState(false);
  async function load() {
    const r = await fetch("/api/admin/finance"); const b = await r.json(); if (b.error) return setFloatErr(b.error);
    setCoa(b.chartOfAccounts); setCc(b.costCentres); if (b.settings) { setVat(String(b.settings.vat_rate ?? "0")); setRec(!!b.settings.vat_recoverable); }
  }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/finance", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setFloatErr(b.error ?? "Failed.");
    setFloatErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>Accounting & Tax Settings</h1>
      {floatErr && <p role="alert">{floatErr}</p>}{msg && <p>{msg}</p>}
      <h2>Chart of Accounts</h2>
      <p><input placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} /> <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} /> <select value={type} onChange={(e) => setType(e.target.value)}><option>Asset</option><option>Liability</option><option>Equity</option><option>Revenue</option><option>Expense</option></select> <button type="button" onClick={() => post({ op: "add_account", code, name, accountType: type }, "Account added.")}>Add Account</button></p>
      {coa.map((a, i) => <p key={i} style={{ fontFamily: "monospace", fontSize: 12 }}>{String(a.code)} · {String(a.name)} · {String(a.account_type)}</p>)}
      <h2>Cost Centres</h2>
      <p><input placeholder="Code" value={ccCode} onChange={(e) => setCcCode(e.target.value)} /> <input placeholder="Name" value={ccName} onChange={(e) => setCcName(e.target.value)} /> <button type="button" onClick={() => post({ op: "add_cost_centre", code: ccCode, name: ccName }, "Cost centre added.")}>Add Cost Centre</button></p>
      {cc.map((a, i) => <p key={i} style={{ fontFamily: "monospace", fontSize: 12 }}>{String(a.code)} · {String(a.name)}</p>)}
      <h2>UAE VAT & Currency</h2>
      <p><input value={vat} onChange={(e) => setVat(e.target.value)} /> % <label><input type="checkbox" checked={rec} onChange={(e) => setRec(e.target.checked)} /> VAT recoverable</label> <button type="button" onClick={() => post({ op: "save_settings", vatRate: vat, vatRecoverable: rec }, "Saved.")}>Save VAT</button></p>
      <p>Currency: AED (fixed). VAT is configurable and never hardcoded.</p>
    </section>
  );
}
