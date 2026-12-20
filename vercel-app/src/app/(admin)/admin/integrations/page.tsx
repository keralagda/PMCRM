"use client";
import { useEffect, useState } from "react";

export default function Integrations() {
  const [d, setD] = useState<Record<string, unknown> | null>(null); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [keyName, setKeyName] = useState(""); const [rawKey, setRawKey] = useState("");
  const [hookUrl, setHookUrl] = useState(""); const [hookSecret, setHookSecret] = useState("");
  const [csv, setCsv] = useState("name,serial,customer\nCAT 320,SN-320-01,Acme LLC\nCAT 320,SN-320-01,Acme LLC\nExcavator X,SN-X-02,Beta Co");
  const [mapping, setMapping] = useState({ name: "name", serial: "serial", customer: "customer" });
  const [dry, setDry] = useState<Record<string, unknown> | null>(null);
  const [floatErr, setFloatErr] = useState("");
  async function load() { const r = await fetch("/api/admin/integrations"); const b = await r.json(); if (b.error) return setFloatErr(b.error); setD(b); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string, url = "/api/admin/integrations") {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setFloatErr(b.error ?? "Failed.");
    setFloatErr(""); setMsg(ok); load(); return b;
  }
  return (
    <section>
      <h1>API Gateway & Integrations</h1>
      {floatErr && <p role="alert">{floatErr}</p>}{msg && <p>{msg}</p>}
      <h2>API Keys</h2>
      <p><input placeholder="Key name" value={keyName} onChange={(e) => setKeyName(e.target.value)} /> <button type="button" onClick={async () => { const b = await post({ op: "create_api_key", name: keyName }, "API key created."); if (b?.rawKey) setRawKey(b.rawKey); }}>Create Key</button></p>
      {rawKey && <p>Copy now: <code>{rawKey}</code></p>}
      {((d?.apiKeys ?? []) as Record<string, unknown>[]).map((k) => <p key={String(k.id)}>{String(k.name)} · rate {String(k.rate_limit)} · {k.revoked ? "Revoked" : "Active"} <button type="button" onClick={() => post({ op: "revoke_api_key", id: k.id }, "Revoked.")}>Revoke</button></p>)}
      <h2>Webhooks</h2>
      <p><input placeholder="https://example.com/hook" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} /> <button type="button" onClick={async () => { const b = await post({ op: "create_webhook", url: hookUrl, events: ["work_order.created"] }, "Webhook created."); if (b?.secret) setHookSecret(b.secret); }}>Add Webhook</button></p>
      {hookSecret && <p>Signing secret (copy now): <code>{hookSecret}</code></p>}
      {((d?.webhooks ?? []) as Record<string, unknown>[]).map((w) => <p key={String(w.id)}>{String(w.url)} · {String(w.status)} <button type="button" onClick={async () => { await post({ op: "test_delivery", webhookId: w.id, secret: hookSecret || "missing-secret" }, "Delivery queued with HMAC signature."); }}>Test Delivery</button></p>)}
      <h2>Dead-Letter Queue</h2>
      {((d?.deliveries ?? []) as Record<string, unknown>[]).map((x) => <p key={String(x.id)}>{String(x.status)} · attempts {String(x.attempts)} <button type="button" onClick={() => post({ op: "retry_delivery", id: x.id }, "Retry queued.")}>Replay</button></p>)}
      <h2>Zoho CRM & Zoho Books</h2>
      {((d?.integrations ?? []) as Record<string, unknown>[]).map((i, n) => <p key={n}>{String(i.provider)} · <strong>{String(i.status)}</strong> </p>)}
      <p><button type="button" onClick={() => post({ op: "zoho_connect_attempt" }, "Attempted.")}>Connect Zoho</button> — shows Not Connected until real credentials exist.</p>
      <h2>CRM Import & Map Wizard</h2>
      <p><textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} style={{ width: "100%" }} /></p>
      <p><input value={mapping.name} onChange={(e) => setMapping({ ...mapping, name: e.target.value })} /> <input value={mapping.serial} onChange={(e) => setMapping({ ...mapping, serial: e.target.value })} /> <input value={mapping.customer} onChange={(e) => setMapping({ ...mapping, customer: e.target.value })} /></p>
      <p><button type="button" onClick={async () => { const b = await post({ op: "dry_run", csv, mapping, fileName: "customers.csv" }, "Dry run done.", "/api/admin/integrations/import"); if (b) setDry(b); }}>Dry Run</button></p>
      {dry && <p>Valid: {String(dry.validCount)} · Errors: {Array.isArray(dry.errors) ? (dry.errors as string[]).join("; ") : ""} · Duplicates: {Array.isArray(dry.duplicates) ? (dry.duplicates as string[]).join("; ") : ""} <button type="button" onClick={() => post({ op: "execute", sessionId: (dry.session as Record<string, unknown>).id, csv, mapping }, "Imported.", "/api/admin/integrations/import")}>Execute Import</button></p>}
    </section>
  );
}
