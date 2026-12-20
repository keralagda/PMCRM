import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext(); const g = guardStaff(ctx); if (g) return g;
  const p = await q(ctx!.owner, "select id, name, employee_no, role, team, shift_name, phone, status, skills, certifications, leave_balance from staff_profiles where id=$1 and owner_id=$2", [ctx!.staffId, ctx!.owner]);
  const leave = await q(ctx!.owner, "select * from leave_requests where owner_id=$1 and staff_id=$2 order by created_at desc limit 20", [ctx!.owner, ctx!.staffId]);
  const activity = await q(ctx!.owner, "select entity, action, at from audit_log where owner_id=$1 and actor=$2 order by at desc limit 50", [ctx!.owner, ctx!.authUserId]);
  return Response.json({ profile: p.rows[0] ?? null, leave: leave.rows, activity: activity.rows });
}
