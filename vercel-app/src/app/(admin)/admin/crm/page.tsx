import { Suspense } from "react";
import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import CrmConsole from "@/app/components/admin/CrmConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return (
    <Suspense fallback={<p style={{ color: "#8fa9c4" }}>Loading CRM Workspace…</p>}>
      <CrmConsole />
    </Suspense>
  );
}
