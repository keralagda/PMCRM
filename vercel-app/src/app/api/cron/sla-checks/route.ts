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
  // SLA checks: open jobs past due date, notify owner.
  const r = await pool.query(
    `select owner_id, count(*)::int as n from work_orders
     where status not in ('closed') and due_at is not null and due_at < now()
     group by owner_id`
  );
  for (const row of r.rows) {
    await notify(row.owner_id, "SLA breach", `${row.n} open job(s) past due date.`);
  }
  return Response.json({ ok: true, breaches: r.rows.length });
}
