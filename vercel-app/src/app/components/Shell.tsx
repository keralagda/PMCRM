"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useExperience } from "@/app/components/Experience";
import { EXPERIENCE_LEVELS } from "@/lib/format";

export default function Shell({ children }: { children: ReactNode }) {
  const { level, setLevel, dark, setDark } = useExperience();
  const pathname = usePathname();
  const advanced = level === "advanced" || level === "architect";
  // Admin and Field Staff workspaces each have their own dedicated shell & navigation.
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/staff")) {
    return <>{children}</>;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link href="/jobs" className="app-brand">
          <span className="app-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </span>
          <span className="app-brand-text">
            <strong>POWERLINE MACHINERY</strong>
            <small>H8-HCM v1</small>
          </span>
        </Link>
        <nav aria-label="Main" className="app-nav">
          <Link href="/jobs" className={pathname?.startsWith("/jobs") ? "app-nav-active" : undefined}>Jobs</Link>
          <Link href="/staff">My Work</Link>
          <Link href="/admin">Admin Console</Link>
          <Link href="/admin/accounting">Accounting</Link>
          <Link href="/admin/hrms">HRMS</Link>
          <Link href="/settings" className={pathname?.startsWith("/settings") ? "app-nav-active" : undefined}>Field Settings</Link>
        </nav>
        <span className="app-header-actions">
          <label className="app-level-label">
            Level{" "}
            <select value={level} onChange={(e) => setLevel(e.target.value as never)}>
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setDark(!dark)}>{dark ? "Light" : "Dark"}</button>
        </span>
      </header>
      {advanced && (
        <p className="app-adv-banner">Advanced panels visible at level {level}.</p>
      )}
      <main className="app-main">{children}</main>
    </div>
  );
}
