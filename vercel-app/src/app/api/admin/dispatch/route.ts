import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const [jobs, staff, escalations, rentals, qms] = await Promise.all([
    q(o, `select w.id, w.ref, w.title, w.priority, w.visit_state, w.due_at, w.safety_hold,
      c.name as customer_name, m.serial as machine_serial, m.model as machine_model,
      (select sp.name from job_assignments ja join staff_profiles sp on sp.id=ja.staff_id where ja.work_order_id=w.id limit 1) as assigned_staff
      from work_orders w
      left join customers c on c.id=w.customer_id
      left join machines m on m.id=w.machine_id
      where w.owner_id=$1 order by w.created_at desc limit 50`, [o]),
    q(o, "select id, name, role, team from staff_profiles where owner_id=$1 order by name", [o]),
    q(o, `select e.*, w.ref as job_ref, w.title as job_title from escalations e
      left join work_orders w on w.id=e.work_order_id
      where e.owner_id=$1 order by e.created_at desc limit 50`, [o]),
    q(o, `select r.*, c.name as customer_name, m.serial as machine_serial, m.model as machine_model
      from rental_agreements r
      left join customers c on c.id=r.customer_id
      left join machines m on m.id=r.machine_id
      where r.owner_id=$1 order by r.created_at desc limit 40`, [o]),
    q(o, "select * from qms_records where owner_id=$1 order by created_at desc limit 40", [o]),
  ]);
  return Response.json({ jobs: jobs.rows, staff: staff.rows, escalations: escalations.rows, rentals: rentals.rows, qms: qms.rows });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const o = ctx!.owner;
  const actor = ctx!.authUserId;
  const body = await req.json().catch(() => null);
  const op = String(body?.op ?? "");

  if (op === "assign_staff") {
    if (!body?.workOrderId || !body?.staffId) return Response.json({ error: "Work order and staff required." }, { status: 400 });
    await q(o, "delete from job_assignments where owner_id=$1 and work_order_id=$2", [o, body.workOrderId]);
    await q(o, "insert into job_assignments (owner_id, work_order_id, staff_id) values ($1,$2,$3)", [o, body.workOrderId, body.staffId]);
    await auditTransition(o, "work_order", String(body.workOrderId), "dispatched", actor, null, { staffId: body.staffId }, null);
    return Response.json({ ok: true });
  }

  if (op === "resolve_escalation") {
    const status = String(body?.status ?? "resolved");
    if (!["approved", "assigned", "resolved", "rejected"].includes(status)) return Response.json({ error: "Invalid status." }, { status: 400 });
    const r = await q(o, "update escalations set status=$1 where id=$2 and owner_id=$3 returning *", [status, body.id, o]);
    if (!r.rows[0]) return Response.json({ error: "Escalation not found." }, { status: 404 });
    if (status === "resolved") {
      const woId = (r.rows[0] as Record<string, unknown>).work_order_id;
      if (woId) await q(o, "update work_orders set visit_state='IN_PROGRESS' where id=$1 and owner_id=$2", [woId, o]);
    }
    await auditTransition(o, "escalation", String(body.id), `status_${status}`, actor, null, { status }, null);
    return Response.json({ escalation: r.rows[0] });
  }

  if (op === "create_qms") {
    if (!body?.title) return Response.json({ error: "QMS title required." }, { status: 400 });
    const ref = `QMS-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
    const r = await q(
      o,
      `insert into qms_records (owner_id, ref, kind, title, severity, root_cause, corrective_action)
       values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [o, ref, body?.kind || "NCR", body.title, body?.severity || "normal", body?.rootCause || null, body?.correctiveAction || null]
    );
    await auditTransition(o, "qms_record", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { ref, kind: body?.kind }, null);
    return Response.json({ record: r.rows[0] }, { status: 201 });
  }

  if (op === "create_rental") {
    if (!body?.startDate || !body?.endDate) return Response.json({ error: "Start and end dates required." }, { status: 400 });
    const ref = `RNT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
    const r = await q(
      o,
      `insert into rental_agreements (owner_id, rental_no, customer_id, machine_id, start_date, end_date, billing_cycle, rate_fils, deposit_fils, notes)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
      [o, ref, body?.customerId || null, body?.machineId || null, body.startDate, body.endDate, body?.billingCycle || "Monthly",
       Math.round(Number(body?.rateAed ?? 0) * 100), Math.round(Number(body?.depositAed ?? 0) * 100), body?.notes || null]
    );
    await auditTransition(o, "rental_agreement", String((r.rows[0] as Record<string, unknown>).id), "created", actor, null, { ref }, null);
    return Response.json({ rental: r.rows[0] }, { status: 201 });
  }

  return Response.json({ error: "Unknown op." }, { status: 400 });
}
