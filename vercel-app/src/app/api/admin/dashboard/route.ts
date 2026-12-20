import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  // Formulas shown in UI. All counts are live DB values (V, no sample metrics).
  const [fleet, jobs, approvals, revenue, stock, queues] = await Promise.all([
    q<{ n: string }>(o, "select count(*)::text as n from machines where owner_id=$1 and status='active'", [o]),
    q(o, `select visit_state, count(*)::int as n, count(*) filter (where priority='emergency')::int as em from work_orders where owner_id=$1 group by visit_state`, [o]),
    q<{ n: string }>(o, "select count(*)::text as n from approvals where owner_id=$1 and status='Pending'", [o]),
    q<{ rev: string }>(o, "select coalesce(sum(total_fils),0)::text as rev from purchase_orders where owner_id=$1", [o]),
    q<{ shorts: string }>(o, "select count(*)::text as shorts from products where owner_id=$1 and stock <= reorder_at", [o]),
    q(o, `select w.id, w.ref, w.title, w.visit_state, w.priority, w.due_at, c.name as customer, m.model as machine, w.step
      from work_orders w left join customers c on c.id=w.customer_id left join machines m on m.id=w.machine_id
      where w.owner_id=$1 order by w.due_at asc nulls last limit 50`, [o]),
  ]);
  const telemetry = await q(o, `select entity, action, at from audit_log where owner_id=$1 order by at desc limit 20`, [o]);
  const escal = await q<{ n: string }>(o, "select count(*)::text as n from escalations where owner_id=$1 and status='requested'", [o]);
  const jobsArr = jobs.rows as Record<string, unknown>[];
  const open = jobsArr.filter((j) => !["APPROVED", "RETURNED"].includes(String(j.visit_state))).reduce((s, j) => s + Number(j.n), 0);
  const blocked = jobsArr.filter((j) => ["BLOCKED", "ESCALATION_REQUESTED"].includes(String(j.visit_state))).reduce((s, j) => s + Number(j.n), 0);
  return Response.json({
    kpis: {
      activeFleet: Number((fleet.rows[0] as Record<string, unknown>).n),
      openJobs: open, blockedJobs: blocked,
      emergencyJobs: jobsArr.reduce((s, j) => s + Number(j.em ?? 0), 0),
      activeEscalations: Number((escal.rows[0] as Record<string, unknown>).n),
      pendingApprovals: Number((approvals.rows[0] as Record<string, unknown>).n),
      monthlyRevenueFils: (revenue.rows[0] as Record<string, unknown>).rev,
      stockShortages: Number((stock.rows[0] as Record<string, unknown>).shorts),
      pmComplianceNote: "PM compliance = (active machines with next_service_at in future) / active fleet. No fake %.",
    },
    queues: {
      NewJobs: (queues.rows as Record<string, unknown>[]).filter((r) => r.visit_state === "SCHEDULED"),
      Upcoming: (queues.rows as Record<string, unknown>[]).filter((r) => ["ACCEPTED", "TRAVELLING", "ARRIVED"].includes(String(r.visit_state))),
      InProgress: (queues.rows as Record<string, unknown>[]).filter((r) => ["IN_PROGRESS", "PAUSED_WAITING"].includes(String(r.visit_state))),
      Blocked: (queues.rows as Record<string, unknown>[]).filter((r) => ["BLOCKED", "ESCALATION_REQUESTED"].includes(String(r.visit_state))),
      AwaitingReview: (queues.rows as Record<string, unknown>[]).filter((r) => r.visit_state === "SUBMITTED_FOR_REVIEW"),
      Completed: (queues.rows as Record<string, unknown>[]).filter((r) => ["APPROVED", "RETURNED"].includes(String(r.visit_state))),
    },
    telemetry: telemetry.rows,
  });
}
