import { getStaffContext, guardFinance, isFieldRole } from "@/lib/auth-field";
// Finance isolation probe (V): field roles get 403 even with valid sign-in.
export const dynamic = "force-dynamic";
export async function GET() {
  const ctx = await getStaffContext();
  const g = guardFinance(ctx);
  if (g) return g;
  if (isFieldRole(ctx?.role ?? null)) return Response.json({ error: "Forbidden." }, { status: 403 });
  return Response.json({ error: "Finance summary is not available in this build." }, { status: 501 });
}
