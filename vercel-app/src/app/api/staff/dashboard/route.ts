import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { owner, staffId } = ctx!;
  const today = new Date().toISOString().slice(0, 10);
  const assigned = await q(
    owner,
    `select w.id, w.ref, w.title, w.status, w.step, w.visit_state, w.priority, w.due_at,
            m.make, m.model, m.serial, c.name as customer
     from work_orders w
     left join job_assignments a on a.work_order_id = w.id and a.owner_id = w.owner_id
     left join machines m on m.id = w.machine_id
     left join customers c on c.id = w.customer_id
     where w.owner_id = $1 and (a.staff_id = $2 or w.assigned_to = $2)
     order by w.due_at asc nulls last limit 50`,
    [owner, staffId]
  );
  const rows = assigned.rows as Record<string, unknown>[];
  const kpi = {
    today: rows.length,
    inProgress: rows.filter((r) => ["IN_PROGRESS", "TRAVELLING", "ARRIVED", "PAUSED_WAITING"].includes(String(r.visit_state))).length,
    awaitingReview: rows.filter((r) => r.visit_state === "SUBMITTED_FOR_REVIEW").length,
    overdueUrgent: rows.filter((r) => r.due_at && new Date(String(r.due_at)) < new Date()).length,
  };
  const punch = staffId
    ? await q(owner, "select kind, status, at from attendance_punches where owner_id=$1 and staff_id=$2 order by at desc limit 1", [owner, staffId])
    : { rows: [] };
  const last = (punch.rows as Record<string, unknown>[])[0] ?? null;
  const shiftStatus = !last ? "Not Checked In" : last.kind === "CHECK_OUT" ? "Checked Out" : last.kind === "BREAK_START" ? "On Break" : "On Duty";
  const actionNeeded = await q(
    owner,
    `select w.ref, w.title from work_orders w
     join job_assignments a on a.work_order_id=w.id
     where w.owner_id=$1 and a.staff_id=$2 and (w.visit_state='RETURNED' or w.safety_hold=true) limit 20`,
    [owner, staffId]
  );
  return Response.json({ kpi, shiftStatus, activeJob: rows[0] ?? null, jobs: rows, actionNeeded: actionNeeded.rows, staff: { id: staffId } });
}
