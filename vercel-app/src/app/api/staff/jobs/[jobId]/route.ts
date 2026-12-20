import { q } from "@/lib/db";
import { getStaffContext, guardStaff } from "@/lib/auth-field";
import { auditTransition, notifyStaff } from "@/lib/audit2";
export const dynamic = "force-dynamic";

const VISIT_STATES = new Set(["SCHEDULED","ACCEPTED","TRAVELLING","ARRIVED","IN_PROGRESS","PAUSED_WAITING","WORK_COMPLETED","CUSTOMER_ACKNOWLEDGED","SUBMITTED_FOR_REVIEW","APPROVED","RETURNED","BLOCKED","ESCALATION_REQUESTED"]);
const ORDER: Record<string, number> = { SCHEDULED:0, ACCEPTED:1, TRAVELLING:2, ARRIVED:3, IN_PROGRESS:4, PAUSED_WAITING:4, WORK_COMPLETED:6, CUSTOMER_ACKNOWLEDGED:7, SUBMITTED_FOR_REVIEW:8, APPROVED:9, RETURNED:8, BLOCKED:4, ESCALATION_REQUESTED:4 };

async function jobForStaff(owner: string, staffId: string | null, jobId: string) {
  const r = await q(
    owner,
    `select w.*, a.staff_id as assigned_staff, m.make, m.model, m.serial, m.engine_model, m.meter as machine_meter,
            m.coverage_badge, c.name as customer, s.name as site_name, s.address as site_address
     from work_orders w
     left join job_assignments a on a.work_order_id=w.id and a.owner_id=w.owner_id and a.staff_id=$2
     left join machines m on m.id=w.machine_id
     left join customers c on c.id=w.customer_id
     left join customer_sites s on s.customer_id=w.customer_id
     where w.id=$1 and w.owner_id=$3 limit 1`,
    [jobId, staffId, owner]
  );
  return r.rows[0] as Record<string, unknown> | undefined;
}

export async function GET(_req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { jobId } = await params;
  const job = await jobForStaff(ctx!.owner, ctx!.staffId, jobId);
  if (!job) return Response.json({ error: "Not found." }, { status: 404 });
  if (job.assigned_staff !== ctx!.staffId) return Response.json({ error: "Forbidden." }, { status: 403 });
  const [logs, inspections, fixes, evidence, escalations, usage, kit] = await Promise.all([
    q(ctx!.owner, "select * from work_logs where owner_id=$1 and work_order_id=$2 order by at desc limit 100", [ctx!.owner, jobId]),
    q(ctx!.owner, "select * from inspections where owner_id=$1 and work_order_id=$2 order by at desc limit 100", [ctx!.owner, jobId]),
    q(ctx!.owner, "select * from fixes where owner_id=$1 and work_order_id=$2 order by at desc limit 100", [ctx!.owner, jobId]),
    q(ctx!.owner, "select * from evidence_items where owner_id=$1 and work_order_id=$2 order by at desc limit 100", [ctx!.owner, jobId]),
    q(ctx!.owner, "select * from escalations where owner_id=$1 and work_order_id=$2 order by created_at desc limit 20", [ctx!.owner, jobId]),
    q(ctx!.owner, "select * from parts_usage where owner_id=$1 and work_order_id=$2 order by at desc limit 50", [ctx!.owner, jobId]),
    // Kit linked to this job's machine through its service plan. Part numbers and qty only.
    q(ctx!.owner, `select k.name as kit_name, k.interval_hours, i.sku, i.qty, i.alternative_sku, p.name as part_name
      from service_plans sp
      join maintenance_kits k on k.id=sp.kit_id and k.owner_id=sp.owner_id
      left join kit_items i on i.kit_id=k.id and i.owner_id=k.owner_id
      left join parts_catalog_public p on p.owner_id=i.owner_id and p.sku=i.sku
      where sp.owner_id=$1 and sp.machine_id=$2 order by k.interval_hours, i.sku limit 100`, [ctx!.owner, job.machine_id ?? null]),
  ]);
  return Response.json({ job, logs: logs.rows, inspections: inspections.rows, fixes: fixes.rows, evidence: evidence.rows, escalations: escalations.rows, partsUsage: usage.rows, kit: kit.rows });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const ctx = await getStaffContext();
  const g = guardStaff(ctx);
  if (g) return g;
  const { jobId } = await params;
  const body = await req.json().catch(() => null);
  const job = await jobForStaff(ctx!.owner, ctx!.staffId, jobId);
  if (!job) return Response.json({ error: "Not found." }, { status: 404 });
  if (job.assigned_staff !== ctx!.staffId) return Response.json({ error: "Forbidden." }, { status: 403 });

  // GPS / visit-state transition
  if (body?.visitState && VISIT_STATES.has(String(body.visitState))) {
    const target = String(body.visitState);
    const prev = String(job.visit_state);
    const prevRank = ORDER[prev] ?? 0;
    if ((ORDER[target] ?? 0) < prevRank && !["BLOCKED","ESCALATION_REQUESTED","RETURNED","PAUSED_WAITING"].includes(target)) {
      return Response.json({ error: "State cannot go back." }, { status: 409 });
    }
    if (target === "IN_PROGRESS" && job.safety_hold) {
      return Response.json({ error: "Safety hold is active. Stop Work is set." }, { status: 423 });
    }
    if ((target === "ARRIVED" || target === "WORK_COMPLETED") && !body?.gps && !body?.gpsException) {
      return Response.json({ error: "GPS or GPS exception reason is required." }, { status: 400 });
    }
    // Ensure a visit row exists
    await q(ctx!.owner, `insert into service_visits (owner_id, work_order_id, state, tech_staff_id, gps_lat, gps_lng, gps_accuracy, gps_captured_at, gps_exception_reason)
      values ($1,$2,$3,$4,nullif($5,'')::numeric,nullif($6,'')::numeric,nullif($7,'')::numeric,nullif($8,'')::timestamptz,$9)
      on conflict do nothing`, [
      ctx!.owner, jobId, target, ctx!.staffId,
      body?.gps?.lng ?? "", body?.gps?.lat ?? "", body?.gps?.accuracy ?? "",
      body?.gps?.capturedAt ?? "", body?.gpsException ?? null,
    ]).catch(() => {});
    const upd = await q(ctx!.owner, `update work_orders set visit_state=$1, step = case when $1='WORK_COMPLETED' then 3 when $1='SUBMITTED_FOR_REVIEW' then 4 when $1='APPROVED' then 5 else step end, updated_at=now() where id=$2 and owner_id=$3 returning *`,
      [target, jobId, ctx!.owner]);
    await auditTransition(ctx!.owner, "work_order", jobId, `visit_${target}`, ctx!.authUserId, { visit_state: prev }, { visit_state: target }, body?.gpsException ?? null);
    return Response.json({ workOrder: upd.rows[0] });
  }

  // Meter reading (reject regression unless exception)
  if (body?.meter !== undefined) {
    const meter = Number(body.meter);
    if (!Number.isFinite(meter) || meter < 0) return Response.json({ error: "Invalid meter." }, { status: 400 });
    const last = await q<{ meter: string }>(ctx!.owner, "select meter from meter_readings where owner_id=$1 and machine_id=$2 order by recorded_at desc limit 1", [ctx!.owner, job.machine_id]);
    const readingFloor = Number(last.rows[0]?.meter ?? 0);
    const machineFloor = Number(job.machine_meter ?? 0);
    const lastMeter = Math.max(readingFloor, machineFloor);
    if (meter < lastMeter && !body?.meterException) return Response.json({ error: `Meter ${meter} is lower than last verified ${lastMeter}. Exception required.` }, { status: 409 });
    if (job.machine_id) {
      await q(ctx!.owner, "insert into meter_readings (owner_id, machine_id, meter, recorded_by) values ($1,$2,$3,$4)", [ctx!.owner, job.machine_id, meter, ctx!.authUserId]);
      await q(ctx!.owner, "update machines set meter=$1, updated_at=now() where id=$2 and owner_id=$3", [meter, job.machine_id, ctx!.owner]);
    }
    await auditTransition(ctx!.owner, "meter", jobId, "meter_reading", ctx!.authUserId, { meter: lastMeter }, { meter }, body?.meterException ?? null);
    return Response.json({ meter });
  }

  // Safety hold toggle
  if (typeof body?.safetyHold === "boolean") {
    const r = await q(ctx!.owner, "update work_orders set safety_hold=$1, updated_at=now() where id=$2 and owner_id=$3 returning *", [body.safetyHold, jobId, ctx!.owner]);
    await auditTransition(ctx!.owner, "work_order", jobId, body.safetyHold ? "safety_hold_on" : "safety_hold_off", ctx!.authUserId, { safety_hold: job.safety_hold }, { safety_hold: body.safetyHold }, body?.reason ?? null);
    if (body.safetyHold) await notifyStaff(ctx!.owner, null, "Safety hold", `${String(job.ref)} stopped by ${ctx!.staffName ?? "field staff"}.`, `/jobs/${jobId}`);
    return Response.json({ workOrder: r.rows[0] });
  }

  // Safety hazard checklist complete
  if (Array.isArray(body?.hazardItems)) {
    for (const it of body.hazardItems) {
      if (!it?.item || !["Pass","Fail","Needs Attention","N/A"].includes(String(it.result))) continue;
      await q(ctx!.owner, "insert into hazard_checklists (owner_id, work_order_id, item, result, notes) values ($1,$2,$3,$4,$5)", [ctx!.owner, jobId, it.item, it.result, it.notes ?? null]);
    }
    await auditTransition(ctx!.owner, "work_order", jobId, "hazard_checklist", ctx!.authUserId, null, { count: body.hazardItems.length }, null);
    return Response.json({ ok: true });
  }

  // QR verify
  if (body?.verifySerial) {
    if (body.verifySerial !== job.serial) return Response.json({ error: "Serial does not match this job." }, { status: 409 });
    await auditTransition(ctx!.owner, "work_order", jobId, "qr_verified", ctx!.authUserId, null, { serial: body.verifySerial }, null);
    return Response.json({ ok: true });
  }

  // Completion submit (validation gate)
  if (body?.completion) {
    const c = body.completion;
    if (!c.summary?.trim()) return Response.json({ error: "Summary of work performed is required." }, { status: 400 });
    if (!c.testResults?.trim()) return Response.json({ error: "Test results are required." }, { status: 400 });
    const ev = await q(ctx!.owner, "select stage from evidence_items where owner_id=$1 and work_order_id=$2", [ctx!.owner, jobId]);
    const stages = new Set((ev.rows as Record<string, unknown>[]).map((r) => String(r.stage)));
    if (!c.exceptionReason && (!stages.has("before") || !stages.has("after"))) return Response.json({ error: "Before and After photos are required, or an exception reason." }, { status: 400 });
    const logs = await q(ctx!.owner, "select count(*)::int as n from work_logs where owner_id=$1 and work_order_id=$2", [ctx!.owner, jobId]);
    if (Number((logs.rows[0] as Record<string, unknown>).n) === 0) return Response.json({ error: "Work-performed notes are required." }, { status: 400 });
    const sig = c.signature;
    if (!c.exceptionReason && !(sig?.signerName && sig?.acknowledged)) return Response.json({ error: "Customer signature + acknowledgement required, or an exception reason." }, { status: 400 });
    const rep = await q(ctx!.owner, `insert into completion_reports (owner_id, work_order_id, summary, test_results, meter, parts_summary, outstanding, next_service_at, exception_reason, status)
      values ($1,$2,$3,$4,nullif($5,'')::numeric,$6,$7,nullif($8,'')::timestamptz,$9,'Submitted') returning *`,
      [ctx!.owner, jobId, c.summary, c.testResults, c.meter ?? "", c.partsSummary ?? "", c.outstanding ?? "", c.nextServiceAt ?? "", c.exceptionReason ?? null]);
    if (sig?.signerName) {
      let fileId: string | null = null;
      if (sig.signatureFileId) fileId = String(sig.signatureFileId);
      await q(ctx!.owner, `insert into signatures (owner_id, work_order_id, kind, file_id, signer_name, designation, phone, acknowledged, exception_reason)
        values ($1,$2,'work_ack',nullif($3,'')::uuid,$4,$5,$6,$7,$8)`,
        [ctx!.owner, jobId, fileId ?? "", sig.signerName, sig.designation ?? null, sig.phone ?? null, !!sig.acknowledged, c.exceptionReason ?? null]);
    }
    await q(ctx!.owner, "update work_orders set visit_state='SUBMITTED_FOR_REVIEW', step=4, updated_at=now() where id=$1 and owner_id=$2", [jobId, ctx!.owner]);
    await auditTransition(ctx!.owner, "work_order", jobId, "submitted_for_review", ctx!.authUserId, { visit_state: job.visit_state }, { visit_state: "SUBMITTED_FOR_REVIEW" }, c.exceptionReason ?? null);
    return Response.json({ report: rep.rows[0] }, { status: 201 });
  }

  return Response.json({ error: "Unknown action." }, { status: 400 });
}
