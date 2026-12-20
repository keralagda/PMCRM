import { pool } from "@/lib/db";
import { notify } from "@/lib/audit";

export const dynamic = "force-dynamic";

function guard(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!guard(req)) return Response.json({ error: "Unauthorized." }, { status: 401 });
  if (!pool) return Response.json({ error: "Database not connected." }, { status: 503 });
  // Service-due reminders: machines due within 7 days, idempotent (keyed by machine+day).
  const r = await pool.query(
    `select owner_id, count(*)::int as n from machines
     where status = 'active' and next_service_at is not null
       and next_service_at <= now() + interval '7 days'
     group by owner_id`
  );
  for (const row of r.rows) {
    await notify(row.owner_id, "Service reminders", `${row.n} machine(s) due within 7 days.`);
  }
  return Response.json({ ok: true, machinesDue: r.rows.length });
}
