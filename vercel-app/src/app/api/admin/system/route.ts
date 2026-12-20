import { q } from "@/lib/db";
import { getAdminContext, guardAdmin } from "@/lib/auth-admin";
import { auditTransition } from "@/lib/audit2";

export const dynamic = "force-dynamic";
const SECRET_KEY = /secret|password|token|key|signature|cost_fils|payroll/i;

function redact(obj: unknown): unknown {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(redact);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v);
  }
  return out;
}

export async function GET(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const view = searchParams.get("view") ?? "audit";
  const o = ctx!.owner;

  if (view === "audit") {
    const parts = ["owner_id=$1"]; const vals: unknown[] = [o];
    const actor = searchParams.get("actor"); const entity = searchParams.get("entity"); const action = searchParams.get("action"); const from = searchParams.get("from"); const to = searchParams.get("to");
    if (actor) { vals.push(actor); parts.push(`actor::text = $${vals.length}`); }
    if (entity) { vals.push(entity); parts.push(`entity = $${vals.length}`); }
    if (action) { vals.push(action); parts.push(`action = $${vals.length}`); }
    if (from) { vals.push(from); parts.push(`at >= $${vals.length}::timestamptz`); }
    if (to) { vals.push(to); parts.push(`at <= $${vals.length}::timestamptz`); }
    const r = await q<Record<string, unknown>>(o, `select id, entity, entity_id, action, actor, at, previous_state, new_state, reason from audit_log where ${parts.join(" and ")} order by at desc limit 200`, vals);
    const rows: Record<string, unknown>[] = r.rows.map((row) => ({ ...row, previous_state: redact(row.previous_state), new_state: redact(row.new_state) }));
    if (searchParams.get("format") === "csv") {
      const head = "id,at,entity,entity_id,action,actor,reason\n";
      const csv = rows.map((r) => [r.id, r.at, r.entity, r.entity_id, r.action, r.actor, r.reason ?? ""].map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
      return new Response(head + csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=audit-log.csv" } });
    }
    return Response.json({ audit: rows });
  }

  if (view === "quality") {
    const [noSerial, staleMeter, dupCustomers, orphanVisits] = await Promise.all([
      q<{ n: string }>(o, "select count(*)::text as n from machines where owner_id=$1 and (serial is null or serial='')", [o]),
      q<{ n: string }>(o, "select count(*)::text as n from machines where owner_id=$1 and updated_at < now() - interval '90 days'", [o]),
      q<{ n: string }>(o, "select count(*)::text as n from (select lower(name), count(*) c from customers where owner_id=$1 group by 1 having count(*) > 1) x", [o]),
      q<{ n: string }>(o, "select count(*)::text as n from service_visits where owner_id=$1 and work_order_id is null", [o]),
    ]);
    return Response.json({ quality: {
      missingSerials: Number((noSerial.rows[0] as Record<string, unknown>).n),
      staleMeterReadings: Number((staleMeter.rows[0] as Record<string, unknown>).n),
      duplicateCustomerCandidates: Number((dupCustomers.rows[0] as Record<string, unknown>).n),
      orphanedVisits: Number((orphanVisits.rows[0] as Record<string, unknown>).n),
    }});
  }

  if (view === "onboarding") {
    const r = await q(o, "select step, done from onboarding_checks where owner_id=$1", [o]);
    return Response.json({ onboarding: r.rows });
  }

  return Response.json({ error: "Unknown view." }, { status: 400 });
}

export async function POST(req: Request) {
  const ctx = await getAdminContext();
  const denied = guardAdmin(ctx);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (body?.op === "complete_step") {
    const r = await q(ctx!.owner, "update onboarding_checks set done=$1 where owner_id=$2 and step=$3 returning *", [!!body.done, ctx!.owner, body.step]);
    await auditTransition(ctx!.owner, "onboarding", String(body.step), body.done ? "done" : "reopened", ctx!.authUserId, null, { step: body.step, done: !!body.done }, null);
    return Response.json({ check: r.rows[0] });
  }
  if (body?.op === "run_quality_scan") {
    const [a, b] = await Promise.all([
      q<{ n: string }>(ctx!.owner, "select count(*)::text as n from machines where owner_id=$1 and (serial is null or serial='')", [ctx!.owner]),
      q<{ n: string }>(ctx!.owner, "select count(*)::text as n from (select lower(name) from customers where owner_id=$1 group by 1 having count(*) > 1) x", [ctx!.owner]),
    ]);
    const findings = { missingSerials: Number((a.rows[0] as Record<string, unknown>).n), duplicateCustomers: Number((b.rows[0] as Record<string, unknown>).n) };
    const r = await q(ctx!.owner, "insert into data_quality_scans (owner_id, kind, findings) values ($1,'manual',$2::jsonb) returning *", [ctx!.owner, JSON.stringify(findings)]);
    await auditTransition(ctx!.owner, "data_quality", "manual", "run", ctx!.authUserId, null, findings, null);
    return Response.json({ scan: r.rows[0] }, { status: 201 });
  }
  return Response.json({ error: "Unknown op." }, { status: 400 });
}
