"use client";
import { useEffect, useState } from "react";
import { timeDubai } from "@/lib/format";

const DOC_TYPES = ["Proposal", "Inspection Chart", "Fixes Chart", "Invoice", "Other Bill", "Manual", "AMC Contract", "Certificate", "Report"];
const STATUSES = ["Draft", "Uploaded", "Validated", "Approved", "Finalized", "Archived"];

export default function DmsConsole() {
  const [tab, setTab] = useState<"docs" | "studio">("docs");
  const [docs, setDocs] = useState<Record<string, unknown>[]>([]);
  const [customers, setCustomers] = useState<Record<string, unknown>[]>([]);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const [docForm, setDocForm] = useState({ title: "", docType: "Inspection Chart", customerId: "", notes: "" });
  const [propTitle, setPropTitle] = useState("Annual Heavy Equipment AMC Proposal");
  const [propCustomer, setPropCustomer] = useState("");
  const [blocks, setBlocks] = useState<{ heading: string; body: string }[]>([
    { heading: "Executive Summary", body: "Preventive maintenance, rapid breakdown dispatch, and genuine OEM parts coverage for your fleet." },
    { heading: "Service Scope & SLAs", body: "250 / 500 / 1000-hr scheduled maintenance kits with 4-hour emergency response across Dubai & UAE." },
    { heading: "Commercial Terms (AED)", body: "Quoted exclusive of VAT. Payment terms: 30 days net from invoice approval." },
  ]);

  async function load() {
    const r = await fetch("/api/admin/dms");
    const b = await r.json();
    if (!r.ok) return setErr(b.error ?? "Load failed.");
    setDocs(b.documents ?? []);
    setCustomers(b.customers ?? []);
  }
  useEffect(() => { load(); }, []);

  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/dms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json();
    if (!r.ok) { setErr(b.error ?? "Failed."); return false; }
    setErr(""); setMsg(ok); load(); return true;
  }

  return (
    <section className="console">
      <div className="module-head">
        <h1>Advanced DMS &amp; Proposal Studio</h1>
        <p className="module-sub">Versioned document lifecycle (Draft → Uploaded → Validated → Approved → Finalized → Archived) &amp; multi-page Proposal Builder.</p>
      </div>
      {err && <p role="alert" className="msg-err">{err}</p>}
      {msg && <p className="msg-ok">{msg}</p>}

      <div className="console-tabs">
        <button type="button" className="console-tab" aria-selected={tab === "docs"} onClick={() => setTab("docs")}>Document Registry ({docs.length})</button>
        <button type="button" className="console-tab" aria-selected={tab === "studio"} onClick={() => setTab("studio")}>Proposal Studio (Builder)</button>
      </div>

      {tab === "docs" && (
        <>
          <div className="console-card">
            <h2>Register Document</h2>
            <form className="console-grid" onSubmit={async (e) => { e.preventDefault(); if (await post({ op: "create", ...docForm }, "Document registered.")) setDocForm({ title: "", docType: "Inspection Chart", customerId: "", notes: "" }); }}>
              <label className="field">Title *<input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} /></label>
              <label className="field">Type<select value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}>{DOC_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="field">Customer<select value={docForm.customerId} onChange={(e) => setDocForm({ ...docForm, customerId: e.target.value })}><option value="">— Optional —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              <label className="field">Notes<input value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} /></label>
              <div className="btn-row"><button type="submit" className="btn btn-primary">+ Create Document</button></div>
            </form>
          </div>
          <div className="console-table-wrap">
            <table className="data-table">
              <thead><tr><th>Doc #</th><th>Title</th><th>Type</th><th>Customer</th><th>Ver</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
              <tbody>
                {docs.length === 0 ? <tr><td colSpan={8} style={{ textAlign: "center", color: "#8fa9c4" }}>No documents registered yet.</td></tr> : docs.map((d) => (
                  <tr key={String(d.id)}>
                    <td className="mono">{String(d.doc_no)}</td>
                    <td className="col-wrap"><strong>{String(d.title)}</strong></td>
                    <td>{String(d.doc_type)}</td>
                    <td>{String(d.customer_name ?? "—")}</td>
                    <td className="mono">v{String(d.version)}</td>
                    <td><span className="pill pill-blue">{String(d.status)}</span></td>
                    <td className="col-time">{timeDubai(String(d.updated_at))}</td>
                    <td>
                      <div className="btn-row">
                        <select className="inline-input" style={{ width: 120 }} value={String(d.status)} onChange={(e) => post({ op: "set_status", id: d.id, status: e.target.value }, `Status set to ${e.target.value}.`)}>
                          {STATUSES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <button type="button" className="btn btn-sm" onClick={() => post({ op: "new_version", id: d.id }, "Created new version (Draft).")}>+ Version</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "studio" && (
        <div className="cc-bento-2">
          <div className="console-card">
            <h2>Multi-Page Proposal Composer</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label className="field">Proposal Title<input value={propTitle} onChange={(e) => setPropTitle(e.target.value)} /></label>
              <label className="field">Customer<select value={propCustomer} onChange={(e) => setPropCustomer(e.target.value)}><option value="">— Select —</option>{customers.map((c) => <option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select></label>
              {blocks.map((b, i) => (
                <div key={i} style={{ border: "1px solid #1f3958", borderRadius: 8, padding: 10, background: "#0a1526" }}>
                  <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                    <input value={b.heading} onChange={(e) => setBlocks(blocks.map((x, xi) => xi === i ? { ...x, heading: e.target.value } : x))} placeholder="Section heading" style={{ flex: 1 }} />
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => setBlocks(blocks.filter((_, xi) => xi !== i))}>Remove</button>
                  </div>
                  <textarea rows={3} value={b.body} onChange={(e) => setBlocks(blocks.map((x, xi) => xi === i ? { ...x, body: e.target.value } : x))} style={{ width: "100%" }} />
                </div>
              ))}
              <div className="btn-row">
                <button type="button" className="btn" onClick={() => setBlocks([...blocks, { heading: "New Section", body: "" }])}>+ Add Page Block</button>
                <button type="button" className="btn btn-primary" onClick={() => post({ op: "create", title: propTitle, docType: "Proposal", customerId: propCustomer || null, contentJson: { blocks } }, "Proposal saved to DMS as v1 Draft.")}>Save Proposal to DMS</button>
              </div>
            </div>
          </div>

          <div className="console-card">
            <h2>Live Branded Preview</h2>
            <div style={{ border: "1px solid #2563eb", borderRadius: 10, padding: 20, background: "#081221" }}>
              <div style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "#38bdf8", textTransform: "uppercase", fontWeight: 700 }}>Powerline Machinery · Commercial Proposal</div>
              <h3 style={{ margin: "6px 0 16px", fontSize: 20, color: "#f1f7ff" }}>{propTitle || "Untitled Proposal"}</h3>
              {blocks.map((b, i) => (
                <div key={i} style={{ marginBottom: 14, paddingTop: 12, borderTop: "1px solid #1b2c47" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#8fd0ff", marginBottom: 4 }}>{i + 1}. {b.heading}</div>
                  <p style={{ margin: 0, fontSize: 13, color: "#dbe7f5", whiteSpace: "pre-wrap" }}>{b.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
