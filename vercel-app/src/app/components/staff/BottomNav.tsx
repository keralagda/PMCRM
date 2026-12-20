"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/staff", label: "Home" },
  { href: "/staff/jobs", label: "My Jobs" },
  { href: "/staff/scan", label: "Scan QR" },
  { href: "/staff/work-logs", label: "Log Work" },
  { href: "/staff/escalations", label: "Help" },
];

export default function BottomNav() {
  const path = usePathname() ?? "";
  return (
    <nav aria-label="Primary" className="staff-bottom-nav">
      {TABS.map((t) => {
        const active = path === t.href || (t.href !== "/staff" && path.startsWith(`${t.href}/`));
        return (
          <Link key={t.label} href={t.href} className={active ? "staff-tab-active" : undefined}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
