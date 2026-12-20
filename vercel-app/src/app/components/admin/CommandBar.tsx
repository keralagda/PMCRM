"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useExperience } from "@/app/components/Experience";

export type WorkspaceKey = "Service & Control" | "CRM" | "Accounting" | "HRMS" | "Studio" | "All";
type Hit = { type: string; label: string; href: string };

const WORKSPACES: WorkspaceKey[] = ["Service & Control", "CRM", "Accounting", "HRMS", "Studio"];

export default function CommandBar({
  workspace,
  onWorkspaceChange,
}: {
  workspace: WorkspaceKey;
  onWorkspaceChange: (ws: WorkspaceKey) => void;
}) {
  const { level, setLevel, dark, setDark } = useExperience();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [approvals, setApprovals] = useState<number | null>(null);
  const [openJobs, setOpenJobs] = useState<number | null>(null);
  const [health, setHealth] = useState("checking");

  const isArchitect = level === "architect";

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (b?.kpis) {
          setApprovals(b.kpis.pendingApprovals);
          setOpenJobs(b.kpis.openJobs);
        }
      })
      .catch(() => {});
    fetch("/api/health")
      .then((r) => setHealth(r.ok ? "Live" : "Degraded"))
      .catch(() => setHealth("Down"));

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "k" || e.key === "/")) {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/admin/search?q=${encodeURIComponent(q)}`)
      .then((r) => (r.ok ? r.json() : { hits: [] }))
      .then((b) => setHits(b.hits ?? []))
      .catch(() => setHits([]));
  }, [q, open]);

  const healthClass =
    health === "Live"
      ? "health-pill health-ok"
      : health === "Degraded"
      ? "health-pill health-warn"
      : health === "Down"
      ? "health-pill health-err"
      : "health-pill health-idle";

  return (
    <div className="admin-header-wrap">
      {/* Top Brand Header */}
      <header className="admin-topbar">
        <Link href="/admin" className="admin-brand">
          <span className="admin-brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </span>
          <span className="admin-brand-text">
            <strong>POWERLINE MACHINERY</strong>
            <small>UAE Heavy Equipment Business Platform · H8-HCM v1</small>
          </span>
        </Link>

        <div className="admin-topbar-right">
          <button
            type="button"
            className={isArchitect ? "arch-toggle arch-toggle-on" : "arch-toggle"}
            onClick={() => setLevel(isArchitect ? "standard" : "architect")}
            aria-pressed={isArchitect}
            title="Toggle Architect Mode (UI complexity only; does not alter RBAC)"
          >
            <span className="arch-toggle-label">Architect Mode</span>
            <span className="arch-switch" aria-hidden="true">
              <span className="arch-knob" />
            </span>
          </button>

          <button type="button" className="admin-search-trigger" onClick={() => setOpen(true)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span>Search assets, serials, JCs, customers…</span>
            <kbd>Ctrl+K</kbd>
          </button>

          <button
            type="button"
            className="admin-icon-btn"
            onClick={() => setDark(!dark)}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            title={dark ? "Light mode" : "Dark mode"}
          >
            {dark ? "☀" : "☾"}
          </button>

          <div className="admin-user-chip">
            <span className="admin-avatar" aria-hidden="true">OP</span>
            <span className="admin-user-meta">
              <strong>Operations</strong>
              <small>Dubai Hub</small>
            </span>
          </div>
        </div>
      </header>

      {/* Secondary Command Strip (Workspace Switcher + Live Status + Primary Actions) */}
      <div className="admin-commandbar">
        <div className="ws-switcher" role="tablist" aria-label="Workspace">
          {WORKSPACES.map((ws) => (
            <button
              key={ws}
              type="button"
              role="tab"
              aria-selected={workspace === ws}
              className={workspace === ws ? "ws-pill ws-pill-active" : "ws-pill"}
              onClick={() => {
                onWorkspaceChange(ws);
                if (ws === "CRM") router.push("/admin/crm");
                else if (ws === "Accounting") router.push("/admin/accounting");
                else if (ws === "HRMS") router.push("/admin/hrms");
                else if (ws === "Studio") router.push("/admin/studio");
                else if (ws === "Service & Control") router.push("/admin");
              }}
            >
              {ws.toUpperCase()}
            </button>
          ))}
        </div>

        <span aria-live="polite" className={healthClass}>
          System {health}
          {openJobs !== null ? ` · ${openJobs} Active Missions` : ""}
          {approvals !== null ? ` · ${approvals} Approvals` : ""}
        </span>

        <div className="commandbar-actions">
          <Link href="/jobs" className="cmd-btn cmd-btn-primary">+ New Work Order</Link>
          <Link href="/admin/inventory" className="cmd-btn">+ New PO</Link>
          <Link href="/admin/approvals" className="cmd-btn">
            Approvals{approvals !== null ? ` (${approvals})` : ""}
          </Link>
        </div>
      </div>

      {open && (
        <div role="dialog" aria-label="Global search" className="admin-search-overlay" onClick={() => setOpen(false)}>
          <div className="admin-search-modal" onClick={(e) => e.stopPropagation()}>
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers, serials, jobs, staff…" />
            <div className="admin-search-hits">
              {hits.map((h, i) => (
                <p key={i}><Link href={h.href} onClick={() => setOpen(false)}>{h.type}: {h.label}</Link></p>
              ))}
              {hits.length === 0 && <p className="admin-search-empty">No matches.</p>}
            </div>
            <button type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
