import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffContext, isFieldRole, isPrivilegedRole } from "@/lib/auth-field";
import BottomNav from "@/app/components/staff/BottomNav";
import OnlineStatus from "@/app/components/staff/OnlineStatus";
import "./staff.css";

export const dynamic = "force-dynamic";

const GROUPS: [string, [string, string][]][] = [
  ["Daily Work", [
    ["/staff", "My Dashboard"],
    ["/staff/jobs", "My Jobs"],
    ["/staff/scan", "Scan Machine QR"],
    ["/staff/schedule", "My Schedule"],
  ]],
  ["Execution", [
    ["/staff/attendance", "Attendance"],
    ["/staff/work-logs", "Daily Work Log"],
    ["/staff/inspections", "Inspections"],
    ["/staff/fixes", "Repairs & Fixes"],
    ["/staff/evidence", "Photos & Reports"],
    ["/staff/escalations", "Request Help"],
  ]],
  ["My Account", [
    ["/staff/overtime", "Overtime"],
    ["/staff/leave", "My Leave"],
    ["/staff/expenses", "My Expenses"],
    ["/staff/referrals", "My Referrals & Rewards"],
    ["/staff/notifications", "Notifications"],
    ["/staff/profile", "My Profile"],
  ]],
];

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const ctx = await getStaffContext();
  if (!ctx) return <main className="staff-denied"><p>Not signed in.</p></main>;
  const privileged = isPrivilegedRole(ctx.role);
  const field = isFieldRole(ctx.role) || privileged;
  if (!field) return <main className="staff-denied"><p>Forbidden.</p></main>;
  return (
    <div className="staff-root staff-dark">
      <header className="staff-topbar">
        <Link href="/staff" className="staff-brand">
          <span className="staff-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </span>
          <span className="staff-brand-text">
            <strong>POWERLINE · MY WORK</strong>
            <small>Field Service Workspace · H8-HCM v1</small>
          </span>
        </Link>
        <div className="staff-topbar-right">
          <OnlineStatus />
          {privileged && (
            <Link href="/admin" className="staff-top-link">Admin Console</Link>
          )}
        </div>
      </header>
      <div className="staff-shell">
        <aside aria-label="Staff" className="staff-sidebar">
          {GROUPS.map(([title, links]) => (
            <div key={title} className="staff-nav-group">
              <p className="staff-nav-title">{title}</p>
              <nav className="staff-nav">
                {links.map(([href, label]) => (
                  <Link key={href} href={href}>{label}</Link>
                ))}
              </nav>
            </div>
          ))}
        </aside>
        <main className="staff-main">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
