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
  // The admin console has its own command bar and full-width layout.
  if (pathname?.startsWith("/admin")) return <>{children}</>;

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center", padding: "12px 20px", borderBottom: "1px solid #cbd5e1" }}>
        <strong>Powerline Machinery</strong>
        <nav style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
          <Link href="/jobs">Jobs</Link>
          <Link href="/settings">Field Settings</Link>
          <span aria-disabled title="Phase 2">Accounting (Phase 2)</span>
          <span aria-disabled title="Phase 3">HRMS (Phase 3)</span>
        </nav>
        <span style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <label>
            Level{" "}
            <select value={level} onChange={(e) => setLevel(e.target.value as never)}>
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setDark(!dark)}>{dark ? "Light mode" : "Dark mode"}</button>
        </span>
      </header>
      {advanced && (
        <p style={{ padding: "8px 20px", fontSize: 13 }}>Advanced panels visible at level {level}.</p>
      )}
      <main style={{ padding: 20, maxWidth: 960, margin: "0 auto" }}>{children}</main>
    </div>
  );
}
