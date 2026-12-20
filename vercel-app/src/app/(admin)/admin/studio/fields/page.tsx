"use client";
import { useEffect, useState } from "react";

type Field = { id: string; field_key: string; display_label: string; kind: string; classification: string; status: string; version: number };
const KINDS = ["text", "number", "currency", "date", "duration", "select", "multi_select", "dependent_dropdown", "entity_ref", "calculated"];
const CLASSES = ["Configurable Standard", "Custom", "System-Critical"];

export default function Fields() {
  const [fields, setFields] = useState<Field[]>([]); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  const [key, setKey] = useState(""); const [label, setLabel] = useState(""); const [kind, setKind] = useState("text"); const [cls, setCls] = useState("Custom");
  async function load() { const r = await fetch("/api/admin/studio"); const b = await r.json(); if (b.error) return setErr(b.error); setFields(b.fields); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/studio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>Custom Field Builder</h1>
      <p style={{ fontSize: 12 }}>Templates: Heavy Equipment Maintenance (meter, hour interval, filter kit) — reference only, not a certification claim.</p>
      {err && <p role="alert">{err}</p>}{msg && <p>{msg}</p>}
      <h2>Create Field</h2>
      <p><input placeholder="field_key" value={key} onChange={(e) => setKey(e.target.value)} /> <input placeholder="Display label" value={label} onChange={(e) => setLabel(e.target.value)} /> <select value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select> <select value={cls} onChange={(e) => setCls(e.target.value)}>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select> <button type="button" onClick={() => post({ op: "create_field", fieldKey: key, displayLabel: label, kind, classification: cls }, "Field created.")}>Create</button></p>
      <h2>Existing Fields</h2>
      {fields.map((f) => (
        <p key={f.id} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{f.display_label}</strong> ({f.field_key}) · {f.kind} · {f.classification} · v{f.version} · {f.status}{" "}
          <button type="button" onClick={() => post({ op: "update_field", id: f.id, status: "Published" }, "Published with impact check.")}>Publish</button>{" "}
          <button type="button" onClick={() => post({ op: "delete_field", id: f.id }, "Archived.")}>Delete</button>
        </p>
      ))}
    </section>
  );
}
