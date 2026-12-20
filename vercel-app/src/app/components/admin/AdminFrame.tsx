"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import CommandBar from "./CommandBar";
import Sidebar from "./Sidebar";

const DARK_MODULE_PATHS = new Set([
  "/admin/crm",
  "/admin/machines",
  "/admin/jobs",
  "/admin/dispatch",
  "/admin/inventory",
  "/admin/dms",
  "/admin/accounting",
  "/admin/hrms",
  "/admin/overtime",
  "/admin/referrals",
]);

/** Admin shell. Uses the dark command-center theme on the ten read-only module pages. */
export default function AdminFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const path = pathname ?? "";
  const dark = DARK_MODULE_PATHS.has(path) || path.startsWith("/admin/machines/");
  return (
    <div className={dark ? "admin-root admin-dark" : "admin-root"}>
      <CommandBar />
      <div className="admin-shell">
        <Sidebar />
        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
