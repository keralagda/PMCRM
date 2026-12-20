import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import { getAdminModuleData } from "@/lib/admin-modules";
import ModuleView from "@/app/components/admin/ModuleView";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  const data = await getAdminModuleData("referrals", ctx.owner);
  return <ModuleView data={data} />;
}
