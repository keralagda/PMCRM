"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useExperience } from "@/app/components/Experience";
import { EXPERIENCE_LEVELS } from "@/lib/format";

type Hit = { type: string; label: string; href: string };

export default function CommandBar() {
  const { level, setLevel, dark, setDark } = useExperience();
  const [ws, setWs] = useState("Service & Control");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [approvals, setApprovals] = useState<number | null>(null);
  const [health, setHealth] = useState("checking");

  useEffect(() => {
    fetch("/api/admin/dashboard").then((r) => (r.ok ? r.json() : null)).then((b) => { if (b) setApprovals(b.kpis.pendingApprovals); }).catch(() => {});
    fetch("/api/health").then((r) => setHealth(r.ok ? "Healthy" : "Degraded")).catch(() => setHealth("Down"));
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); } if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/admin/search?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : { hits: [] })).then((b) => setHits(b.hits ?? [])).catch(() => setHits([]));
  }, [q, open]);

  return (
    <header className="admin-commandbar" style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 16px", borderBottom: "1px solid #cbd5e1", flexWrap: "wrap" }}>
      <strong className="admin-brand"><span className="admin-brand-mark" aria-hidden="true">PL</span>Powerline Machinery · Admin</strong>
      <select aria-label="Workspace" value={ws} onChange={(e) => setWs(e.target.value)}>
        <option>Service & Control</option><option>Accounting</option><option>HRMS</option>
      </select>
      <button type="button" onClick={() => setOpen(true)} style={{ minHeight: 36 }}>Search (Ctrl+K)</button>
      <label>Level{" "}<select value={level} onChange={(e) => setLevel(e.target.value as never)}>{EXPERIENCE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
      <Link href="/jobs" style={{ minHeight: 36, display: "inline-flex", alignItems: "center" }}>+ New Work Order</Link>
      <Link href="/admin/inventory" style={{ minHeight: 36, display: "inline-flex", alignItems: "center" }}>+ New PO</Link>
      <Link href="/admin/approvals" style={{ minHeight: 36, display: "inline-flex", alignItems: "center" }}>Approvals {approvals !== null ? `(${approvals})` : ""}</Link>
      <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
        <span aria-live="polite">System: <strong>{health}</strong></span>
        <button type="button" onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
      </span>
      {open && (
        <div role="dialog" aria-label="Global search" style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.4)", display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: 80, zIndex: 50 }}>
          <div style={{ background: "#fff", color: "#0f172a", width: "min(640px, 92vw)", padding: 16, borderRadius: 8 }}>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers, serials, jobs, staff…" style={{ width: "100%", minHeight: 44 }} />
            {hits.map((h, i) => <p key={i}><Link href={h.href} onClick={() => setOpen(false)}>{h.type}: {h.label}</Link></p>)}
            {hits.length === 0 && <p>No matches.</p>}
            <button type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </header>
  );
}
