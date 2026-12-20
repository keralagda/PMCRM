"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { WorkspaceKey } from "./CommandBar";

type NavItem = { href: string; label: string; icon: string };
type NavGroup = { title: string; items: NavItem[] };

const SERVICE_GROUPS: NavGroup[] = [
  {
    title: "Main",
    items: [
      { href: "/admin", label: "Dashboard", icon: "grid" },
      { href: "/admin/machines", label: "Assets & Machinery", icon: "truck" },
      { href: "/admin/jobs", label: "Service Desk", icon: "headset" },
    ],
  },
  {
    title: "Workflows",
    items: [
      { href: "/admin/dispatch", label: "Dispatch & QMS / Rentals", icon: "map" },
      { href: "/admin/approvals", label: "Approvals Inbox", icon: "check" },
      { href: "/admin/dms", label: "DMS & Proposal Studio", icon: "file" },
      { href: "/admin/reports", label: "BI Reports & Analytics", icon: "activity" },
      { href: "/portal", label: "Customer Portal", icon: "users" },
    ],
  },
  {
    title: "Field & Service",
    items: [
      { href: "/staff", label: "My Work (Field View)", icon: "wrench" },
      { href: "/staff/scan", label: "Scan Machine QR", icon: "qr" },
    ],
  },
  {
    title: "Inventory & Procurement",
    items: [
      { href: "/admin/inventory", label: "Parts & Purchase Orders", icon: "box" },
    ],
  },
];

const STUDIO_GROUPS: NavGroup[] = [
  {
    title: "Studio & Admin",
    items: [
      { href: "/admin/studio", label: "No-Code Studio", icon: "layers" },
      { href: "/admin/workflows", label: "Workflow Builder", icon: "git" },
      { href: "/admin/ai", label: "AI Control Center", icon: "spark" },
      { href: "/admin/integrations", label: "API & Integrations", icon: "plug" },
      { href: "/admin/system", label: "Data Quality & System", icon: "activity" },
      { href: "/admin/settings/access", label: "Access & Audit Logs", icon: "shield" },
    ],
  },
];

const CRM_GROUPS: NavGroup[] = [
  {
    title: "CRM Workspace",
    items: [
      { href: "/admin/crm", label: "Overview & 360", icon: "grid" },
      { href: "/admin/crm?tab=leads", label: "Leads", icon: "users" },
      { href: "/admin/crm?tab=opportunities", label: "Opportunities Pipeline", icon: "activity" },
      { href: "/admin/crm?tab=customers", label: "Customers, Contacts & Sites", icon: "users" },
      { href: "/admin/crm?tab=quotes", label: "Quotations & Estimates", icon: "file" },
      { href: "/admin/crm?tab=tickets", label: "Support Tickets", icon: "headset" },
      { href: "/admin/crm?tab=contracts", label: "AMC & Contracts", icon: "check" },
      { href: "/admin/crm?tab=activities", label: "Activity Timeline", icon: "clock" },
    ],
  },
];

const ACCOUNTING_GROUPS: NavGroup[] = [
  {
    title: "Accounting Workspace",
    items: [
      { href: "/admin/accounting", label: "Accounting & Profitability", icon: "dollar" },
      { href: "/admin/invoices", label: "Customer Invoices (AR)", icon: "file" },
      { href: "/admin/inventory", label: "Inventory & Procurement", icon: "box" },
      { href: "/admin/reports", label: "BI Reports & Analytics", icon: "activity" },
      { href: "/admin/approvals", label: "Approvals Inbox", icon: "check" },
      { href: "/admin/settings/finance", label: "Finance & Tax Settings", icon: "sliders" },
    ],
  },
];

const HRMS_GROUPS: NavGroup[] = [
  {
    title: "HRMS Workspace",
    items: [
      { href: "/admin/hrms", label: "HRMS & Attendance", icon: "clock" },
      { href: "/admin/overtime", label: "Overtime Shifts", icon: "calendar" },
      { href: "/admin/referrals", label: "Referrals & Rewards", icon: "gift" },
      { href: "/admin/approvals", label: "Approvals Inbox", icon: "check" },
      { href: "/admin/settings/workforce", label: "Workforce Policies", icon: "sliders" },
    ],
  },
];

function visibleGroups(workspace: WorkspaceKey): NavGroup[] {
  if (workspace === "CRM") return CRM_GROUPS;
  if (workspace === "Accounting") return ACCOUNTING_GROUPS;
  if (workspace === "HRMS") return HRMS_GROUPS;
  if (workspace === "Studio") return STUDIO_GROUPS;
  return SERVICE_GROUPS;
}

function Icon({ name }: { name: string }) {
  const props = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "grid": return <svg {...props}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></svg>;
    case "users": return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case "truck": return <svg {...props}><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></svg>;
    case "headset": return <svg {...props}><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" /></svg>;
    case "map": return <svg {...props}><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15" /><path d="M15 6v15" /></svg>;
    case "check": return <svg {...props}><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>;
    case "file": return <svg {...props}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>;
    case "wrench": return <svg {...props}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></svg>;
    case "qr": return <svg {...props}><rect x="3" y="3" width="6" height="6" /><rect x="15" y="3" width="6" height="6" /><rect x="3" y="15" width="6" height="6" /><path d="M15 15h3v3h-3z" /><path d="M21 15v6h-6" /></svg>;
    case "clock": return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "calendar": return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
    case "box": return <svg {...props}><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>;
    case "dollar": return <svg {...props}><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>;
    case "gift": return <svg {...props}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /></svg>;
    case "sliders": return <svg {...props}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>;
    case "layers": return <svg {...props}><path d="m12 2 10 5-10 5L2 7z" /><path d="m2 17 10 5 10-5M2 12l10 5 10-5" /></svg>;
    case "git": return <svg {...props}><circle cx="18" cy="18" r="3" /><circle cx="6" cy="6" r="3" /><path d="M6 21V9a9 9 0 0 0 9 9" /></svg>;
    case "spark": return <svg {...props}><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" /></svg>;
    case "plug": return <svg {...props}><path d="M12 22v-5M9 8V2M15 8V2M18 8v5a6 6 0 0 1-12 0V8Z" /></svg>;
    case "activity": return <svg {...props}><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>;
    case "shield": return <svg {...props}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>;
    default: return null;
  }
}

export default function Sidebar({ workspace = "Service & Control" }: { workspace?: WorkspaceKey }) {
  const [open, setOpen] = useState(true);
  const path = usePathname() ?? "";
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");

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
      <button type="button" className="sidebar-toggle" onClick={() => setOpen(false)}>Hide Menu</button>
      {visibleGroups(workspace).map((g) => (
        <div key={g.title} className="sidebar-group">
          <p className="sidebar-group-title">{g.title}</p>
          {g.items.map((item) => {
            const [itemPath, itemQuery] = item.href.split("?");
            const itemTab = itemQuery ? new URLSearchParams(itemQuery).get("tab") : null;
            const active = itemTab
              ? path === itemPath && currentTab === itemTab
              : itemPath === "/admin/crm"
              ? path === "/admin/crm" && (!currentTab || currentTab === "overview")
              : path === itemPath || (itemPath !== "/admin" && path.startsWith(`${itemPath}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={active ? "sidebar-link sidebar-link-active" : "sidebar-link"}
              >
                <span className="sidebar-icon" aria-hidden="true"><Icon name={item.icon} /></span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
