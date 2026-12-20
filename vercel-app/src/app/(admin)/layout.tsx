import type { ReactNode } from "react";
import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import AdminFrame from "@/app/components/admin/AdminFrame";
import "./admin.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return <AdminFrame>{children}</AdminFrame>;
}
