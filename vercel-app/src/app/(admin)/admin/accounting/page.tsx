import { forbidden } from "next/navigation";
import { getAdminContext } from "@/lib/auth-admin";
import AccountingConsole from "@/app/components/admin/AccountingConsole";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ctx = await getAdminContext();
  if (!ctx) forbidden();
  return <AccountingConsole />;
}
