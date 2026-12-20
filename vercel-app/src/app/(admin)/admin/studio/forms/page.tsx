"use client";
import { useEffect, useState } from "react";

type F = { id: string; name: string; status: string; version: number; schema: { fields?: string[]; logic?: { if?: string; then?: string } } };

const ALLOWED_FIELDS = ["machine_serial", "customer_id", "job_ref", "meter_reading", "notes", "photo"];

export default function Forms() {
  const [forms, setForms] = useState<F[]>([]); const [name, setName] = useState(""); const [sel, setSel] = useState<string[]>([]);
  const [ifField, setIfField] = useState(""); const [thenField, setThenField] = useState(""); const [err, setErr] = useState(""); const [msg, setMsg] = useState("");
  async function load() { const r = await fetch("/api/admin/studio"); const b = await r.json(); if (b.error) return setErr(b.error); setForms(b.forms); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/studio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setErr(b.error ?? "Failed.");
    setErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>Custom Form Builder</h1>
      <p>Components | Live Canvas | Properties. Logic is IF/THEN. Targets are registered services only.</p>
      {err && <p role="alert">{err}</p>}{msg && <p>{msg}</p>}
      <p><input placeholder="Form name" value={name} onChange={(e) => setName(e.target.value)} /></p>
      <fieldset><legend>Canvas components</legend>
        {ALLOWED_FIELDS.map((f) => <label key={f}><input type="checkbox" checked={sel.includes(f)} onChange={(e) => setSel(e.target.checked ? [...sel, f] : sel.filter((x) => x !== f))} /> {f}</label>)}
      </fieldset>
      <p><select value={ifField} onChange={(e) => setIfField(e.target.value)}><option value="">IF…</option>{sel.map((f) => <option key={f}>{f}</option>)}</select> <select value={thenField} onChange={(e) => setThenField(e.target.value)}><option value="">THEN show…</option>{sel.map((f) => <option key={f}>{f}</option>)}</select></p>
      <button type="button" onClick={() => post({ op: "create_form", name, schema: { fields: sel, logic: { if: ifField, then: thenField } } }, "Form saved as Draft.")}>Save Form</button>
      <h2>Forms</h2>
      {forms.map((f) => <p key={f.id}>{f.name} · v{f.version} · {f.status} · {f.schema.fields?.length ?? 0} fields {f.schema.logic?.if ? `· IF ${f.schema.logic.if} THEN ${f.schema.logic.then}` : ""} <button type="button" onClick={() => post({ op: "publish_form", id: f.id }, "Published.")}>Publish</button></p>)}
      <h2>Preview</h2>
      {sel.length === 0 ? <p>Add fields to preview.</p> : sel.map((f) => <p key={f}>{f === ifField && thenField ? `[when ${f}]` : ""} {f}</p>)}
    </section>
  );
}
