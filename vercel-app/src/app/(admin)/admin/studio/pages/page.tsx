"use client";
import { useEffect, useState } from "react";

type P = { id: string; name: string; status: string; version: number; layout: { components?: { type: string; source?: string }[] }; allowed_roles: string[] };
const ALLOWED = ["kpi_card", "data_table", "filter", "chart", "form", "action_button"];
const SOURCES = ["work_orders", "machines", "customers", "approvals", "referrals", "expenses"];

export default function Pages() {
  const [pages, setPages] = useState<P[]>([]); const [name, setName] = useState(""); const [comps, setComps] = useState<{ type: string; source: string }[]>([]);
  const [floatErr, setFloatErr] = useState(""); const [msg, setMsg] = useState("");
  async function load() { const r = await fetch("/api/admin/studio"); const b = await r.json(); if (b.error) return setFloatErr(b.error); setPages(b.pages); }
  useEffect(() => { load(); }, []);
  async function post(body: Record<string, unknown>, ok: string) {
    const r = await fetch("/api/admin/studio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const b = await r.json(); if (!r.ok) return setFloatErr(b.error ?? "Failed.");
    setFloatErr(""); setMsg(ok); load();
  }
  return (
    <section>
      <h1>Custom Page Builder</h1>
      <p>Allowlisted components only: {ALLOWED.join(", ")}. Publishing validates the layout. RBAC is checked on every read.</p>
      {floatErr && <p role="alert">{floatErr}</p>}{msg && <p>{msg}</p>}
      <p><input placeholder="Page name" value={name} onChange={(e) => setName(e.target.value)} /></p>
      <p><button type="button" onClick={() => setComps([...comps, { type: "kpi_card", source: "work_orders" }])}>Add KPI Card</button>{" "}<button type="button" onClick={() => setComps([...comps, { type: "data_table", source: "machines" }])}>Add Data Table</button>{" "}<button type="button" onClick={() => setComps([...comps, { type: "action_button", source: "approvals" }])}>Add Action Button</button></p>
      {comps.map((c, i) => <p key={i}><select value={c.type} onChange={(e) => setComps(comps.map((x, xi) => xi === i ? { ...x, type: e.target.value } : x))}>{ALLOWED.map((a) => <option key={a}>{a}</option>)}</select> <select value={c.source} onChange={(e) => setComps(comps.map((x, xi) => xi === i ? { ...x, source: e.target.value } : x))}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></p>)}
      <button type="button" onClick={() => post({ op: "create_page", name, layout: { components: comps } }, "Page saved as Draft.")}>Save Draft</button>
      <h2>Pages</h2>
      {pages.map((p) => (
        <div key={p.id} style={{ borderBottom: "1px solid #e2e8f0", padding: 6 }}>
          <strong>{p.name}</strong> · v{p.version} · {p.status}
          {" "}<button type="button" onClick={() => post({ op: "page_status", id: p.id, status: "Validate" }, "Validated.")}>Validate</button>
          {" "}<button type="button" onClick={() => post({ op: "page_status", id: p.id, status: "Preview" }, "Preview ready.")}>Preview</button>
          {" "}<button type="button" onClick={() => post({ op: "page_status", id: p.id, status: "Published" }, "Published.")}>Publish</button>
          {" "}<button type="button" onClick={() => post({ op: "rollback_page", id: p.id }, "Rolled back.")}>Rollback</button>
        </div>
      ))}
    </section>
  );
}
