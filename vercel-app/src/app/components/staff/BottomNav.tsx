"use client";
import Link from "next/link";
export default function BottomNav() {
  const tabs = [
    { href: "/staff", label: "Home" },
    { href: "/staff/jobs", label: "My Jobs" },
    { href: "/staff/scan", label: "Scan QR" },
    { href: "/staff/work-logs", label: "Log Work" },
    { href: "/staff/escalations", label: "Help" },
  ];
  return (
    <nav aria-label="Primary" className="staff-bottom-nav">
      {tabs.map((t) => (
        <Link key={t.label} href={t.href} style={{ flex: 1, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center" }}>{t.label}</Link>
      ))}
    </nav>
  );
}
