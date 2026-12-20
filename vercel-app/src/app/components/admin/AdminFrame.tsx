"use client";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useExperience } from "@/app/components/Experience";
import CommandBar, { type WorkspaceKey } from "./CommandBar";
import Sidebar from "./Sidebar";

const DARK_MODULE_PATHS = new Set([
  "/admin",
  "/admin/crm",
  "/admin/machines",
  "/admin/jobs",
  "/admin/dispatch",
  "/admin/inventory",
  "/admin/dms",
  "/admin/accounting",
  "/admin/invoices",
  "/admin/reports",
  "/admin/hrms",
  "/admin/overtime",
  "/admin/referrals",
  "/admin/approvals",
  "/admin/studio",
  "/admin/workflows",
  "/admin/ai",
  "/admin/integrations",
  "/admin/system",
]);

/** Admin shell. Matches the dark Industrial Command Center reference across all core console routes. */
export default function AdminFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { dark: userDark } = useExperience();
  const [workspace, setWorkspace] = useState<WorkspaceKey>("Service & Control");
  const path = pathname ?? "";
  useEffect(() => {
    if (path.startsWith("/admin/crm")) setWorkspace("CRM");
    else if (path.startsWith("/admin/accounting") || path.startsWith("/admin/invoices") || path.startsWith("/admin/settings/finance")) setWorkspace("Accounting");
    else if (path.startsWith("/admin/hrms") || path.startsWith("/admin/overtime") || path.startsWith("/admin/referrals")) setWorkspace("HRMS");
    else if (
      path.startsWith("/admin/studio") ||
      path.startsWith("/admin/workflows") ||
      path.startsWith("/admin/ai") ||
      path.startsWith("/admin/integrations") ||
      path.startsWith("/admin/system") ||
      path.startsWith("/admin/settings/access") ||
      path.startsWith("/admin/settings/operations")
    ) {
      setWorkspace("Studio");
    }
  }, [path]);
  return (
    <div className={userDark ? "admin-root admin-dark" : "admin-root admin-frost"}>
      <CommandBar workspace={workspace} onWorkspaceChange={setWorkspace} />
      <div className="admin-shell">
        <Suspense fallback={<aside className="admin-sidebar" />}>
          <Sidebar workspace={workspace} />
        </Suspense>
        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
