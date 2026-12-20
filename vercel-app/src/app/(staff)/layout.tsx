import Link from "next/link";
import type { ReactNode } from "react";
import { getStaffContext, isFieldRole, isPrivilegedRole } from "@/lib/auth-field";
import BottomNav from "@/app/components/staff/BottomNav";
import OnlineStatus from "@/app/components/staff/OnlineStatus";
import "./staff.css";

export const dynamic = "force-dynamic";

const LINKS = [
  ["/staff", "My Dashboard"], ["/staff/jobs", "My Jobs"], ["/staff/scan", "Scan QR"], ["/staff/schedule", "My Schedule"],
  ["/staff/attendance", "Attendance"], ["/staff/work-logs", "Daily Work Log"], ["/staff/inspections", "Inspections"],
  ["/staff/fixes", "Repairs & Fixes"], ["/staff/evidence", "Photos & Reports"], ["/staff/escalations", "Request Help"],
  ["/staff/overtime", "Overtime"], ["/staff/leave", "My Leave"], ["/staff/expenses", "My Expenses"], ["/staff/referrals", "My Referrals & Rewards"],
  ["/staff/notifications", "Notifications"], ["/staff/profile", "My Profile"],
];

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const ctx = await getStaffContext();
  if (!ctx) return <main style={{ padding: 20 }}><p>Not signed in.</p></main>;
  const field = isFieldRole(ctx.role) || isPrivilegedRole(ctx.role);
  if (!field) return <main style={{ padding: 20 }}><p>Forbidden.</p></main>;
  return (
    <div className="staff-root">
      <div className="staff-shell">
        <aside aria-label="Staff" className="staff-sidebar">
          <strong>My Work</strong> <OnlineStatus />
          <nav className="staff-nav">
            {LINKS.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
          </nav>
        </aside>
        <main className="staff-main">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
