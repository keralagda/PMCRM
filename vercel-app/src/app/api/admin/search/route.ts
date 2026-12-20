import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const qq = (new URL(req.url).searchParams.get("q") ?? "").trim();
  if (!qq) return Response.json({ hits: [] });
  const like = `%${qq}%`;
  const [cust, mach, jobs, staff, po] = await Promise.all([
    q(ctx!.owner, "select id, name from customers where owner_id=$1 and name ilike $2 limit 5", [ctx!.owner, like]),
    q(ctx!.owner, "select id, name, serial from machines where owner_id=$1 and (serial ilike $2 or name ilike $2) limit 5", [ctx!.owner, like]),
    q(ctx!.owner, "select id, ref, title from work_orders where owner_id=$1 and (ref ilike $2 or title ilike $2) limit 5", [ctx!.owner, like]),
    q(ctx!.owner, "select id, name, employee_no from staff_profiles where owner_id=$1 and (name ilike $2 or employee_no ilike $2) limit 5", [ctx!.owner, like]),
    q(ctx!.owner, "select id, ref, supplier from purchase_orders where owner_id=$1 and (ref ilike $2 or supplier ilike $2) limit 5", [ctx!.owner, like]),
  ]);
  const hits = [
    ...(cust.rows as Record<string, unknown>[]).map((r) => ({ type: "Customer", label: String(r.name), href: `/admin/crm?id=${r.id}` })),
    ...(mach.rows as Record<string, unknown>[]).map((r) => ({ type: "Machine", label: `${r.name} · ${r.serial}`, href: `/admin/machines?id=${r.id}` })),
    ...(jobs.rows as Record<string, unknown>[]).map((r) => ({ type: "Job", label: `${r.ref} ${r.title}`, href: `/admin/jobs?id=${r.id}` })),
    ...(staff.rows as Record<string, unknown>[]).map((r) => ({ type: "Staff", label: `${r.name} ${r.employee_no ?? ""}`, href: `/admin/settings/access` })),
    ...(po.rows as Record<string, unknown>[]).map((r) => ({ type: "PO", label: `${r.ref} ${r.supplier}`, href: `/admin/approvals` })),
  ];
  return Response.json({ hits });
}
