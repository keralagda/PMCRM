import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import DmsConsole from "@/app/components/admin/DmsConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return <DmsConsole />;
}
