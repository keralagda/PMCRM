import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import DispatchConsole from "@/app/components/admin/DispatchConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return <DispatchConsole />;
}
