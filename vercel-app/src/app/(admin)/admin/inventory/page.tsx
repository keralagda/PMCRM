import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import ProcurementConsole from "@/app/components/admin/ProcurementConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return <ProcurementConsole />;
}
