import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { owner, staffId } = ctx!;
  const r = await q(
    owner,
    `select w.id, w.ref, w.title, w.status, w.step, w.visit_state, w.priority, w.due_at,
            m.make, m.model, m.serial, c.name as customer
     from work_orders w
     left join job_assignments a on a.work_order_id=w.id and a.owner_id=w.owner_id and a.staff_id=$2
     left join machines m on m.id=w.machine_id
     left join customers c on c.id=w.customer_id
     where w.owner_id=$1 and a.staff_id=$2
     order by w.due_at asc nulls last, w.created_at desc limit 100`,
    [owner, staffId]
  );
  return Response.json({ jobs: r.rows });
}
