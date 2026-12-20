"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const GROUPS: [string, [string, string][]][] = [
  ["Core Operations", [["/admin", "Command Center"], ["/admin/approvals", "Approvals Inbox"], ["/admin/crm", "CRM & Customer 360"], ["/admin/machines", "Customer Machines & PM"], ["/admin/jobs", "Service Desk & Jobs"], ["/admin/dispatch", "Field Dispatch & Escalations"], ["/admin/inventory", "Inventory & Procurement"], ["/admin/dms", "Advanced DMS & Proposal Studio"]]],
  ["Finance & Workforce", [["/admin/accounting", "Accounting & Profitability"], ["/admin/hrms", "HRMS & Attendance"], ["/admin/overtime", "Overtime Management"], ["/admin/referrals", "Referrals & Rewards"]]],
  ["Platform & Architect Tools", [["/admin/studio", "No-Code Studio"], ["/admin/workflows", "Workflow Builder"], ["/admin/ai", "AI Control Center"], ["/admin/integrations", "API Gateway & Integrations"], ["/admin/system", "Data Quality & Reports"], ["/admin/settings/access", "Administration & Audit Logs"]]],
];

export default function Sidebar() {
  const [open, setOpen] = useState(true);
  const path = usePathname();
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const sync = () => setOpen(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  if (!open) return <button type="button" className="sidebar-menu-button" onClick={() => setOpen(true)}>☰ Menu</button>;
  return (
    <aside className="admin-sidebar">
      <button type="button" className="sidebar-toggle" onClick={() => setOpen(false)}>Collapse</button>
      {GROUPS.map(([g, items]) => (
        <div key={g} className="sidebar-group">
          <p className="sidebar-group-title">{g}</p>
          {items.map(([href, label]) => {
            const active = path === href || (href !== "/admin" && (path ?? "").startsWith(`${href}/`));
            return <Link key={href} href={href} className={active ? "sidebar-link sidebar-link-active" : "sidebar-link"}>{label}</Link>;
          })}
        </div>
      ))}
    </aside>
  );
}
